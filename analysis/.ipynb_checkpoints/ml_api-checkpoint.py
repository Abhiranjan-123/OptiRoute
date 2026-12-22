import math
import os
import pickle
import time
from pathlib import Path
import numpy as np
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="OptiRoute ML API (model_train.ipynb aligned)")

METHOD_ORDER = ["NN", "NN_2OPT", "MULTI_START_2OPT", "PERTURB_2OPT"]


def resolve_model_path() -> Path:
    env_path = os.environ.get("OPTIROUTE_MODEL_PATH")
    if env_path:
        return Path(env_path)
    candidates = [
        Path("models/method_selector.pkl"),
        Path("../models/method_selector.pkl"),
        Path("../../models/method_selector.pkl"),
    ]
    for p in candidates:
        if p.exists():
            return p
    return candidates[0]


MODEL_PATH = resolve_model_path()
with open(MODEL_PATH, "rb") as f:
    LOADED_OBJ = pickle.load(f)

if isinstance(LOADED_OBJ, dict) and "model" in LOADED_OBJ:
    CLF = LOADED_OBJ["model"]
    FEATURE_COLS = LOADED_OBJ.get("feature_cols")
else:
    CLF = LOADED_OBJ
    FEATURE_COLS = None

if FEATURE_COLS is None:
    if hasattr(CLF, "feature_names_in_"):
        FEATURE_COLS = list(CLF.feature_names_in_)
    else:
        FEATURE_COLS = ["cities", "budget_ms"]


class OptimizeRequest(BaseModel):
    num_cities: int
    cities: list[str]
    budget_ms: float
    distance_matrix: list[list[float]]


def ordinal(k: int) -> str:
    if 10 <= (k % 100) <= 20:
        return f"{k}th"
    suffix = {1: "st", 2: "nd", 3: "rd"}.get(k % 10, "th")
    return f"{k}{suffix}"


def compute_matrix_features(mat: np.ndarray, budget_ms: float) -> dict:
    n = int(mat.shape[0])
    upper = mat[np.triu_indices(n, k=1)] if n > 1 else np.array([0.0])
    mean_d = float(np.mean(upper)) if len(upper) else 0.0
    std_d = float(np.std(upper)) if len(upper) else 0.0
    cv_d = float(std_d / mean_d) if mean_d > 0 else 0.0
    return {
        "cities": float(n),
        "budget_ms": float(budget_ms),
        "avg_ms": float(budget_ms),
        "avg_cycles": 1.0,
        "mean_dist": mean_d,
        "std_dist": std_d,
        "dist_cv": cv_d,
    }


def tour_distance_mat(mat: np.ndarray, tour: list[int]) -> float:
    n = len(tour)
    if n <= 1:
        return 0.0
    return float(sum(mat[tour[i]][tour[(i + 1) % n]] for i in range(n)))


def nn_tour_mat(mat: np.ndarray, start: int = 0) -> list[int]:
    n = len(mat)
    visited = [False] * n
    tour = [start]
    visited[start] = True
    curr = start
    for _ in range(1, n):
        nxt = min((j for j in range(n) if not visited[j]), key=lambda j: mat[curr][j])
        visited[nxt] = True
        tour.append(nxt)
        curr = nxt
    return tour


def two_opt_mat(mat: np.ndarray, tour: list[int], deadline: float) -> list[int]:
    n = len(tour)
    if n < 4:
        return tour
    improved = True
    while improved and time.perf_counter() < deadline:
        improved = False
        for i in range(n - 1):
            a, b = tour[i], tour[(i + 1) % n]
            for j in range(i + 2, n):
                if i == 0 and j == n - 1:
                    continue
                c, d = tour[j], tour[(j + 1) % n]
                if mat[a][c] + mat[b][d] + 1e-9 < mat[a][b] + mat[c][d]:
                    tour[i + 1 : j + 1] = reversed(tour[i + 1 : j + 1])
                    improved = True
                    break
            if improved:
                break
    return tour


def solve_with_method_mat(mat: np.ndarray, method: str, budget_ms: float):
    n = len(mat)
    t0 = time.perf_counter()
    deadline = t0 + max(1.0, float(budget_ms)) / 1000.0

    if n <= 2:
        tour = list(range(n))
        return tour, round(tour_distance_mat(mat, tour), 2), round((time.perf_counter() - t0) * 1000, 3)

    if method == "NN":
        tour = nn_tour_mat(mat, 0)
    elif method == "NN_2OPT":
        tour = two_opt_mat(mat, nn_tour_mat(mat, 0), deadline)
    elif method == "MULTI_START_2OPT":
        best_tour = None
        best_d = float("inf")
        for s in range(min(n, 8)):
            t = two_opt_mat(mat, nn_tour_mat(mat, s), deadline)
            d = tour_distance_mat(mat, t)
            if d < best_d:
                best_d = d
                best_tour = t
        tour = best_tour
    else:  # PERTURB_2OPT
        best_tour = two_opt_mat(mat, nn_tour_mat(mat, 0), deadline)
        best_d = tour_distance_mat(mat, best_tour)
        if n >= 6:
            kicked = (
                best_tour[: n // 4]
                + best_tour[(3 * n) // 4 :]
                + best_tour[n // 2 : (3 * n) // 4]
                + best_tour[n // 4 : n // 2]
            )
            t2 = two_opt_mat(mat, kicked, deadline)
            if tour_distance_mat(mat, t2) < best_d:
                best_tour = t2
        tour = best_tour

    dist = round(tour_distance_mat(mat, tour), 2)
    ms = round((time.perf_counter() - t0) * 1000, 3)
    return tour, dist, ms


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_path": str(MODEL_PATH),
        "feature_cols": FEATURE_COLS,
        "classes": list(getattr(CLF, "classes_", METHOD_ORDER)),
    }


@app.post("/optimize")
def optimize(req: OptimizeRequest):
    mat = np.asarray(req.distance_matrix, dtype=float)
    n = int(req.num_cities or len(req.cities))
    cities = req.cities[:n]

    feats = compute_matrix_features(mat, req.budget_ms)
    row = {col: float(feats.get(col, 0.0)) for col in FEATURE_COLS}
    X_in = pd.DataFrame([row])[FEATURE_COLS]
    rf_predicted_method = str(CLF.predict(X_in)[0])

    comparison = {}
    for m in METHOD_ORDER:
        tour, dist, ms = solve_with_method_mat(mat, m, req.budget_ms)
        comparison[m] = {
            "tour_indices": tour,
            "tour_cities": [cities[i] for i in tour],
            "total_distance": dist,
            "runtime_ms": ms,
        }

    # Use RF prediction if present in comparison, else fall back to shortest distance method
    chosen_method = (
        rf_predicted_method
        if rf_predicted_method in comparison
        else min(comparison, key=lambda k: comparison[k]["total_distance"])
    )
    best_actual_method = min(comparison, key=lambda k: comparison[k]["total_distance"])

    chosen = comparison[best_actual_method]
    tour = chosen["tour_indices"]

    steps_text = []
    for i, idx in enumerate(tour, start=1):
        nxt = tour[i % len(tour)]
        leg = float(mat[idx][nxt])
        if i < len(tour):
            steps_text.append(f"{ordinal(i)} city to travel: {cities[idx]} -> {cities[nxt]} ({leg:.2f} km)")
        else:
            steps_text.append(f"{ordinal(i)} city: {cities[idx]} -> return to {cities[nxt]} ({leg:.2f} km)")

    return {
        "cities": n,
        "budget_ms": float(req.budget_ms),
        "rf_predicted_method": rf_predicted_method,
        "selected_method": chosen_method,
        "best_method": best_actual_method,
        "tour": tour,
        "distance": chosen["total_distance"],
        "steps_text": steps_text,
        "textual_summary": (
            f"RF predicted {rf_predicted_method} | Best shortest: {best_actual_method} | "
            f"Total: {chosen['total_distance']} km | " + " | ".join(steps_text)
        ),
        "comparison": comparison,
    }
