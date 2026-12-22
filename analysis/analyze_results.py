import csv
import os
import pandas as pd
import matplotlib.pyplot as plt

CSV_PATH = os.path.join("outputs", "results.csv")
OUT_DIR = "outputs"


def _to_float(val):
    if val is None:
        return None
    s = str(val).strip()
    if s == "" or s.upper() == "N/A":
        return None
    try:
        return float(s)
    except ValueError:
        return None


def load_results_flexible(path):
    """
    Reads results.csv even if earlier runs appended rows with 8, 9, or 11 columns.
    Returns a normalized DataFrame with:
    BudgetMs, Method, BestDist, MeanDist, StdDev, AvgMs, AvgCycles
    """
    rows = []
    with open(path, "r", encoding="utf-8", errors="replace", newline="") as f:
        reader = csv.reader(f)
        for parts in reader:
            if not parts:
                continue
            first = parts[0].strip().lower()
            if first in ("budgetms", "run_id", "instance"):
                continue

            # Case A: Summary format (8 columns):
            # BudgetMs,Method,BestDist,MeanDist,StdDev,AvgGap%,AvgMs,AvgCycles
            if len(parts) == 8:
                budget_ms = _to_float(parts[0])
                method = parts[1].strip()
                best_dist = _to_float(parts[2])
                mean_dist = _to_float(parts[3])
                std_dev = _to_float(parts[4])
                avg_ms = _to_float(parts[6])
                avg_cycles = _to_float(parts[7])
                if budget_ms is not None and method and mean_dist is not None:
                    rows.append({
                        "BudgetMs": budget_ms,
                        "Method": method,
                        "BestDist": best_dist if best_dist is not None else mean_dist,
                        "MeanDist": mean_dist,
                        "StdDev": std_dev if std_dev is not None else 0.0,
                        "AvgMs": avg_ms if avg_ms is not None else 0.0,
                        "AvgCycles": avg_cycles if avg_cycles is not None else 1.0,
                    })

            # Case B: Per-run format with run_id & best_known (11 columns):
            # run_id,instance,cities,method,budget_ms,seed,distance,best_known,gap_pct,elapsed_ms,cycles
            elif len(parts) == 11:
                method = parts[3].strip()
                budget_ms = _to_float(parts[4])
                dist = _to_float(parts[6])
                elapsed = _to_float(parts[9])
                cycles = _to_float(parts[10])
                if budget_ms is not None and method and dist is not None:
                    rows.append({
                        "BudgetMs": budget_ms,
                        "Method": method,
                        "BestDist": dist,
                        "MeanDist": dist,
                        "StdDev": 0.0,
                        "AvgMs": elapsed if elapsed is not None else 0.0,
                        "AvgCycles": cycles if cycles is not None else 1.0,
                    })

            # Case C: Per-run format (9 columns):
            # instance,cities,method,budget_ms,seed,distance,elapsed_ms,cycles,gap_pct
            elif len(parts) == 9:
                method = parts[2].strip()
                budget_ms = _to_float(parts[3])
                dist = _to_float(parts[5])
                elapsed = _to_float(parts[6])
                cycles = _to_float(parts[7])
                if budget_ms is not None and method and dist is not None:
                    rows.append({
                        "BudgetMs": budget_ms,
                        "Method": method,
                        "BestDist": dist,
                        "MeanDist": dist,
                        "StdDev": 0.0,
                        "AvgMs": elapsed if elapsed is not None else 0.0,
                        "AvgCycles": cycles if cycles is not None else 1.0,
                    })

    return pd.DataFrame(rows)


def main():
    if not os.path.exists(CSV_PATH):
        print(f"Error: {CSV_PATH} not found. Run the C++ solver first.")
        return

    df = load_results_flexible(CSV_PATH)
    if df.empty:
        print("Error: No valid numeric rows found in results.csv.")
        return

    method_order = ["NN", "NN_2OPT", "MULTI_START_2OPT", "PERTURB_2OPT"]
    df = df[df["Method"].isin(method_order)].copy()
    df["Method"] = pd.Categorical(df["Method"], categories=method_order, ordered=True)
    df = df.sort_values(["BudgetMs", "Method"]).reset_index(drop=True)

    summary = (
        df.groupby(["BudgetMs", "Method"], observed=False, as_index=False)
        .agg(
            BestDist=("BestDist", "min"),
            MeanDist=("MeanDist", "mean"),
            StdDev=("StdDev", "mean"),
            AvgMs=("AvgMs", "mean"),
            AvgCycles=("AvgCycles", "mean"),
        )
        .dropna(subset=["MeanDist"])
    )

    os.makedirs(OUT_DIR, exist_ok=True)
    summary_csv = os.path.join(OUT_DIR, "summary_analysis.csv")
    summary.to_csv(summary_csv, index=False, float_format="%.2f")

    print("\n=== OPTIRoute Final Analysis Summary ===")
    print(summary.to_string(index=False))
    print(f"\nSaved summary table to: {summary_csv}")

    # Chart 1: Mean Distance vs Time Budget (ms)
    plt.figure(figsize=(8, 5))
    for method in method_order:
        sub = summary[summary["Method"] == method]
        if not sub.empty:
            plt.plot(
                sub["BudgetMs"],
                sub["MeanDist"],
                marker="o",
                linewidth=2,
                label=method,
            )
    plt.title("Mean Tour Distance vs. Time Budget")
    plt.xlabel("Time Budget (ms)")
    plt.ylabel("Mean Distance")
    plt.grid(True, linestyle="--", alpha=0.5)
    plt.legend()
    plt.tight_layout()
    chart1 = os.path.join(OUT_DIR, "mean_dist_vs_budget.png")
    plt.savefig(chart1, dpi=200)
    plt.close()

    # Chart 2: Average Cycles per Method
    plt.figure(figsize=(8, 5))
    budgets = sorted(summary["BudgetMs"].unique())
    for b in budgets:
        sub = summary[summary["BudgetMs"] == b]
        plt.plot(
            sub["Method"].astype(str),
            sub["AvgCycles"],
            marker="s",
            linewidth=2,
            label=f"{int(b)} ms",
        )
    plt.title("Average Search Cycles Across Methods")
    plt.xlabel("Heuristic Method")
    plt.ylabel("Average Cycles")
    plt.grid(True, linestyle="--", alpha=0.5)
    plt.legend(title="Budget")
    plt.tight_layout()
    chart2 = os.path.join(OUT_DIR, "cycles_comparison.png")
    plt.savefig(chart2, dpi=200)
    plt.close()

    print(f"Saved charts: {chart1} and {chart2}")


if __name__ == "__main__":
    main()
