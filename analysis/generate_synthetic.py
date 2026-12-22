import csv
import math
import random
from pathlib import Path


def save_csv(filepath: Path, points: list[tuple[float, float]]) -> None:
  filepath.parent.mkdir(parents=True, exist_ok=True)
  with open(filepath, "w", newline="", encoding="utf-8") as f:
    writer = csv.writer(f)
    writer.writerow(["id", "x", "y"])
    for idx, (x, y) in enumerate(points, start=1):
      writer.writerow([idx, round(x, 2), round(y, 2)])


def generate_uniform(n: int, seed: int, bound: float = 1000.0) -> list[tuple[float, float]]:
  rng = random.Random(seed)
  return [(rng.uniform(0.0, bound), rng.uniform(0.0, bound)) for _ in range(n)]


def generate_clustered(
    n: int,
    seed: int,
    num_clusters: int = 4,
    spread: float = 45.0,
    bound: float = 1000.0,
) -> list[tuple[float, float]]:
  rng = random.Random(seed)
  # Arrange cluster centers cleanly around a circle inside [150, 850]
  cx_mid, cy_mid = bound * 0.5, bound * 0.5
  radius = bound * 0.30
  centers = []
  for k in range(num_clusters):
    angle = (2.0 * math.pi * k) / num_clusters
    centers.append((cx_mid + radius * math.cos(angle), cy_mid + radius * math.sin(angle)))

  points = []
  for i in range(n):
    cx, cy = centers[i % num_clusters]
    x = min(max(rng.gauss(cx, spread), 0.0), bound)
    y = min(max(rng.gauss(cy, spread), 0.0), bound)
    points.append((x, y))
  return points


def main() -> None:
  out_dir = Path("data/synthetic")

  save_csv(out_dir / "uniform_100.csv", generate_uniform(100, seed=101))
  save_csv(out_dir / "clustered_100.csv", generate_clustered(100, seed=102, num_clusters=4, spread=40.0))

  save_csv(out_dir / "uniform_250.csv", generate_uniform(250, seed=201))
  save_csv(out_dir / "clustered_250.csv", generate_clustered(250, seed=202, num_clusters=5, spread=45.0))

  print("Successfully created:")
  print(" - data/synthetic/uniform_100.csv")
  print(" - data/synthetic/clustered_100.csv")
  print(" - data/synthetic/uniform_250.csv")
  print(" - data/synthetic/clustered_250.csv")


if __name__ == "__main__":
  main()
