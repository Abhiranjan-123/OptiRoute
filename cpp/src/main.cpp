#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdlib>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <numeric>
#include <random>
#include <sstream>
#include <string>
#include <unordered_map>
#include <vector>

using Clock = std::chrono::steady_clock;

struct Point {
    double x = 0.0;
    double y = 0.0;
};

struct Instance {
    std::string name;
    std::vector<Point> pts;
    bool is_tsplib_euc2d = false;
    double best_known = -1.0;
    std::vector<std::vector<double>> dist;
};

struct RunResult {
    std::string instance;
    std::string method;
    int budget_ms = 0;
    int seed = 0;
    double distance = 0.0;
    double elapsed_ms = 0.0;
    int cycles = 0;
    double gap_pct = -1.0;
};

struct MethodStats {
    std::string method;
    int runs = 0;
    double best_dist = std::numeric_limits<double>::infinity();
    double sum_dist = 0.0;
    double sum_sq_dist = 0.0;
    double sum_elapsed = 0.0;
    long long total_cycles = 0;
    double sum_gap = 0.0;
    int gap_count = 0;

    void add(const RunResult& r) {
        ++runs;
        if (r.distance < best_dist) best_dist = r.distance;
        sum_dist += r.distance;
        sum_sq_dist += r.distance * r.distance;
        sum_elapsed += r.elapsed_ms;
        total_cycles += r.cycles;
        if (r.gap_pct >= 0.0) {
            sum_gap += r.gap_pct;
            ++gap_count;
        }
    }

    double mean_dist() const { return runs > 0 ? sum_dist / runs : 0.0; }

    double std_dev_dist() const {
        if (runs <= 1) return 0.0;
        double m = mean_dist();
        double var = (sum_sq_dist / runs) - (m * m);
        return var > 0.0 ? std::sqrt(var) : 0.0;
    }

    double avg_elapsed() const { return runs > 0 ? sum_elapsed / runs : 0.0; }
    double avg_cycles() const { return runs > 0 ? static_cast<double>(total_cycles) / runs : 0.0; }
    double avg_gap() const { return gap_count > 0 ? sum_gap / gap_count : -1.0; }
};

static std::string trim(const std::string& s) {
    size_t start = s.find_first_not_of(" \t\r\n");
    if (start == std::string::npos) return "";
    size_t end = s.find_last_not_of(" \t\r\n");
    return s.substr(start, end - start + 1);
}

static void build_distance_matrix(Instance& inst) {
    int n = static_cast<int>(inst.pts.size());
    inst.dist.assign(n, std::vector<double>(n, 0.0));
    for (int i = 0; i < n; ++i) {
        for (int j = i + 1; j < n; ++j) {
            double dx = inst.pts[i].x - inst.pts[j].x;
            double dy = inst.pts[i].y - inst.pts[j].y;
            double d = std::hypot(dx, dy);
            if (inst.is_tsplib_euc2d) {
                d = std::floor(d + 0.5);
            }
            inst.dist[i][j] = d;
            inst.dist[j][i] = d;
        }
    }
}

static std::unordered_map<std::string, double> load_best_known(const std::string& path) {
    std::unordered_map<std::string, double> table;
    std::ifstream in(path.c_str());
    if (!in.is_open()) return table;

    std::string line;
    while (std::getline(in, line)) {
        line = trim(line);
        if (line.empty() || line[0] == '#') continue;
        size_t comma = line.find(',');
        if (comma == std::string::npos) continue;
        std::string key = trim(line.substr(0, comma));
        std::string val_str = trim(line.substr(comma + 1));
        try {
            table[key] = std::stod(val_str);
        } catch (...) {
        }
    }
    return table;
}

static bool load_tsp_file(const std::string& filepath, const std::string& name, Instance& inst) {
    std::ifstream in(filepath.c_str());
    if (!in.is_open()) return false;

    inst.name = name;
    inst.is_tsplib_euc2d = true;
    inst.pts.clear();

    std::string line;
    bool in_coords = false;
    while (std::getline(in, line)) {
        line = trim(line);
        if (line.empty()) continue;
        if (line == "EOF") break;

        if (!in_coords) {
            if (line.rfind("EDGE_WEIGHT_TYPE", 0) == 0 && line.find("EUC_2D") == std::string::npos) {
                inst.is_tsplib_euc2d = false;
            }
            if (line == "NODE_COORD_SECTION") {
                in_coords = true;
            }
            continue;
        }

        std::istringstream iss(line);
        int id = 0;
        double x = 0.0, y = 0.0;
        if (iss >> id >> x >> y) {
            inst.pts.push_back({x, y});
        }
    }

    if (inst.pts.size() < 4) return false;
    build_distance_matrix(inst);
    return true;
}

static bool load_csv_file(const std::string& filepath, const std::string& name, Instance& inst) {
    std::ifstream in(filepath.c_str());
    if (!in.is_open()) return false;

    inst.name = name;
    inst.is_tsplib_euc2d = false;
    inst.pts.clear();

    std::string line;
    while (std::getline(in, line)) {
        line = trim(line);
        if (line.empty() || line[0] == '#') continue;

        std::vector<std::string> cols;
        std::stringstream ss(line);
        std::string item;
        while (std::getline(ss, item, ',')) {
            cols.push_back(trim(item));
        }

        try {
            if (cols.size() >= 3) {
                double x = std::stod(cols[1]);
                double y = std::stod(cols[2]);
                inst.pts.push_back({x, y});
            } else if (cols.size() == 2) {
                double x = std::stod(cols[0]);
                double y = std::stod(cols[1]);
                inst.pts.push_back({x, y});
            }
        } catch (...) {
        }
    }

    if (inst.pts.size() < 4) return false;
    build_distance_matrix(inst);
    return true;
}

static double tour_length(const std::vector<std::vector<double>>& dist, const std::vector<int>& tour) {
    double total = 0.0;
    int n = static_cast<int>(tour.size());
    for (int i = 0; i < n; ++i) {
        total += dist[tour[i]][tour[(i + 1) % n]];
    }
    return total;
}

static std::vector<int> build_nn_tour(const std::vector<std::vector<double>>& dist, int start_node) {
    int n = static_cast<int>(dist.size());
    std::vector<int> tour;
    tour.reserve(n);
    std::vector<bool> visited(n, false);

    int curr = start_node;
    visited[curr] = true;
    tour.push_back(curr);

    for (int step = 1; step < n; ++step) {
        int best_next = -1;
        double best_d = std::numeric_limits<double>::infinity();
        for (int cand = 0; cand < n; ++cand) {
            if (!visited[cand] && dist[curr][cand] < best_d) {
                best_d = dist[curr][cand];
                best_next = cand;
            }
        }
        visited[best_next] = true;
        tour.push_back(best_next);
        curr = best_next;
    }
    return tour;
}

static void improve_two_opt(const std::vector<std::vector<double>>& dist,
                            std::vector<int>& tour,
                            Clock::time_point deadline) {
    int n = static_cast<int>(tour.size());
    const double eps = 1e-9;
    bool improved = true;

    while (improved) {
        if (Clock::now() >= deadline) return;
        improved = false;

        for (int i = 0; i < n - 1; ++i) {
            if ((i & 15) == 0 && Clock::now() >= deadline) return;
            int a = tour[i];
            int b = tour[(i + 1) % n];

            for (int j = i + 2; j < n; ++j) {
                if (i == 0 && j == n - 1) continue;
                int c = tour[j];
                int d = tour[(j + 1) % n];

                double before = dist[a][b] + dist[c][d];
                double after = dist[a][c] + dist[b][d];
                if (after + eps < before) {
                    std::reverse(tour.begin() + i + 1, tour.begin() + j + 1);
                    improved = true;
                    break;
                }
            }
            if (improved) break;
        }
    }
}

static std::vector<int> double_bridge_kick(const std::vector<int>& tour, std::mt19937& rng) {
    int n = static_cast<int>(tour.size());
    if (n < 8) {
        std::vector<int> copy = tour;
        std::uniform_int_distribution<int> dist_idx(1, n - 1);
        int i = dist_idx(rng);
        int j = dist_idx(rng);
        if (i > j) std::swap(i, j);
        std::reverse(copy.begin() + i, copy.begin() + j + 1);
        return copy;
    }

    std::uniform_int_distribution<int> step_dist(1, n / 4);
    int p1 = step_dist(rng);
    int p2 = p1 + step_dist(rng);
    int p3 = p2 + step_dist(rng);

    std::vector<int> kicked;
    kicked.reserve(n);
    kicked.insert(kicked.end(), tour.begin(), tour.begin() + p1);
    kicked.insert(kicked.end(), tour.begin() + p3, tour.end());
    kicked.insert(kicked.end(), tour.begin() + p2, tour.begin() + p3);
    kicked.insert(kicked.end(), tour.begin() + p1, tour.begin() + p2);
    return kicked;
}

static RunResult execute_method(const Instance& inst,
                                const std::string& method,
                                int budget_ms,
                                int seed) {
    int n = static_cast<int>(inst.pts.size());
    std::mt19937 rng(static_cast<uint32_t>(seed * 1009 + n + budget_ms * 31));
    std::uniform_int_distribution<int> start_dist(0, n - 1);

    auto start_time = Clock::now();
    auto deadline = start_time + std::chrono::milliseconds(budget_ms);

    int first_start = start_dist(rng);
    std::vector<int> best_tour = build_nn_tour(inst.dist, first_start);
    double best_cost = tour_length(inst.dist, best_tour);
    int cycles = 1;

    if (method == "NN") {
    } else if (method == "NN_2OPT") {
        improve_two_opt(inst.dist, best_tour, deadline);
        best_cost = tour_length(inst.dist, best_tour);
    } else if (method == "MULTI_START_2OPT") {
        improve_two_opt(inst.dist, best_tour, deadline);
        best_cost = tour_length(inst.dist, best_tour);

        while (Clock::now() < deadline) {
            int s = start_dist(rng);
            std::vector<int> cand = build_nn_tour(inst.dist, s);
            improve_two_opt(inst.dist, cand, deadline);
            double cand_cost = tour_length(inst.dist, cand);
            if (cand_cost < best_cost) {
                best_cost = cand_cost;
                best_tour = std::move(cand);
            }
            ++cycles;
        }
    } else if (method == "PERTURB_2OPT") {
        improve_two_opt(inst.dist, best_tour, deadline);
        best_cost = tour_length(inst.dist, best_tour);

        while (Clock::now() < deadline) {
            std::vector<int> cand = double_bridge_kick(best_tour, rng);
            improve_two_opt(inst.dist, cand, deadline);
            double cand_cost = tour_length(inst.dist, cand);
            if (cand_cost < best_cost) {
                best_cost = cand_cost;
                best_tour = std::move(cand);
            }
            ++cycles;
        }
    }

    auto end_time = Clock::now();
    double elapsed = std::chrono::duration<double, std::milli>(end_time - start_time).count();

    RunResult res;
    res.instance = inst.name;
    res.method = method;
    res.budget_ms = budget_ms;
    res.seed = seed;
    res.distance = best_cost;
    res.elapsed_ms = elapsed;
    res.cycles = cycles;
    if (inst.best_known > 0.0) {
        res.gap_pct = ((best_cost - inst.best_known) / inst.best_known) * 100.0;
    }
    return res;
}

static std::vector<int> prompt_budgets_ms() {
    std::vector<int> budgets;
    while (budgets.empty()) {
        std::cout << "Enter time budget in ms (example: 10 or 20 or 10 20): ";
        std::string line;
        if (!std::getline(std::cin, line)) {
            break;
        }
        std::istringstream iss(line);
        int val = 0;
        while (iss >> val) {
            if (val > 0) {
                budgets.push_back(val);
            }
        }
        if (budgets.empty()) {
            std::cout << "Enter a positive integer in ms.\n";
        }
    }
    return budgets;
}

static bool is_file_empty(const std::string& path) {
    std::ifstream in(path.c_str(), std::ios::binary | std::ios::ate);
    if (!in.is_open()) return true;
    return in.tellg() == 0;
}

static void print_methods_table(std::ostream& out,
                                int budget_ms,
                                int num_seeds,
                                const std::vector<std::string>& methods,
                                const std::unordered_map<std::string, MethodStats>& stats_by_method) {
    out << "\n========================================================================\n";
    out << "OPTIRoute - Budget: " << budget_ms << " ms | Seeds per setup: " << num_seeds << "\n";
    out << "========================================================================\n";
    out << std::left << std::setw(18) << "Method"
        << std::right << std::setw(12) << "BestDist"
        << std::setw(12) << "MeanDist"
        << std::setw(12) << "StdDev"
        << std::setw(11) << "AvgGap%"
        << std::setw(12) << "AvgMs"
        << std::setw(11) << "AvgCycles" << "\n";
    out << "------------------------------------------------------------------------\n";

    for (const auto& m : methods) {
        auto it = stats_by_method.find(m);
        if (it == stats_by_method.end() || it->second.runs == 0) continue;
        const MethodStats& s = it->second;

        out << std::left << std::setw(18) << m
            << std::right << std::setw(12) << std::fixed << std::setprecision(2) << s.best_dist
            << std::setw(12) << std::fixed << std::setprecision(2) << s.mean_dist()
            << std::setw(12) << std::fixed << std::setprecision(2) << s.std_dev_dist();
        if (s.avg_gap() >= 0.0) {
            out << std::setw(11) << std::fixed << std::setprecision(2) << s.avg_gap();
        } else {
            out << std::setw(11) << "N/A";
        }
        out << std::setw(12) << std::fixed << std::setprecision(2) << s.avg_elapsed()
            << std::setw(11) << std::fixed << std::setprecision(1) << s.avg_cycles() << "\n";
    }
    out << "\n";
}

int main() {
    std::string best_known_path = "data/tsplib/best_known.csv";
    std::string out_csv = "outputs/results.csv";
    int num_seeds = 5;

    std::vector<int> budgets = prompt_budgets_ms();
    if (budgets.empty()) {
        std::cerr << "No valid time budget entered.\n";
        return 1;
    }

    auto best_known_map = load_best_known(best_known_path);
    std::vector<Instance> instances;

    const std::vector<std::pair<std::string, std::string>> tsp_files = {
        {"data/tsplib/berlin52.tsp", "berlin52"},
        {"data/tsplib/eil76.tsp", "eil76"},
        {"data/tsplib/kroA100.tsp", "kroA100"},
        {"data/tsplib/ch150.tsp", "ch150"},
        {"data/tsplib/a280.tsp", "a280"},
        {"data/tsplib/rd400.tsp", "rd400"}
    };

    const std::vector<std::pair<std::string, std::string>> csv_files = {
        {"data/synthetic/uniform_100.csv", "uniform_100"},
        {"data/synthetic/clustered_100.csv", "clustered_100"},
        {"data/synthetic/uniform_250.csv", "uniform_250"},
        {"data/synthetic/clustered_250.csv", "clustered_250"},
        {"data/raw/tsp.csv", "tsp"}
    };

    for (const auto& item : tsp_files) {
        Instance inst;
        if (load_tsp_file(item.first, item.second, inst)) {
            auto it = best_known_map.find(inst.name);
            if (it != best_known_map.end()) inst.best_known = it->second;
            instances.push_back(std::move(inst));
        }
    }

    for (const auto& item : csv_files) {
        Instance inst;
        if (load_csv_file(item.first, item.second, inst)) {
            auto it = best_known_map.find(inst.name);
            if (it != best_known_map.end()) inst.best_known = it->second;
            instances.push_back(std::move(inst));
        }
    }

    if (instances.empty()) {
        std::cerr << "No valid .tsp or .csv datasets found under data/.\n";
        return 1;
    }

    std::sort(instances.begin(), instances.end(),
              [](const Instance& a, const Instance& b) { return a.pts.size() < b.pts.size(); });

    std::system("if not exist outputs mkdir outputs");

    bool write_header = is_file_empty(out_csv);
    std::ofstream out(out_csv.c_str(), std::ios::app);
    if (!out.is_open()) {
        std::cerr << "Failed to open output CSV: " << out_csv << "\n";
        return 1;
    }

    if (write_header) {
        out << "BudgetMs,Method,BestDist,MeanDist,StdDev,AvgGap%,AvgMs,AvgCycles\n";
    }

    const std::vector<std::string> methods = {"NN", "NN_2OPT", "MULTI_START_2OPT", "PERTURB_2OPT"};

    for (int budget : budgets) {
        std::unordered_map<std::string, MethodStats> stats_by_method;
        for (const auto& m : methods) {
            stats_by_method[m].method = m;
        }

        for (const auto& inst : instances) {
            for (const auto& method : methods) {
                for (int seed = 1; seed <= num_seeds; ++seed) {
                    RunResult r = execute_method(inst, method, budget, seed);
                    stats_by_method[method].add(r);
                }
            }
        }

        print_methods_table(std::cout, budget, num_seeds, methods, stats_by_method);

        for (const auto& m : methods) {
            const MethodStats& s = stats_by_method[m];
            out << budget << ","
                << m << ","
                << std::fixed << std::setprecision(2) << s.best_dist << ","
                << std::fixed << std::setprecision(2) << s.mean_dist() << ","
                << std::fixed << std::setprecision(2) << s.std_dev_dist() << ",";
            if (s.avg_gap() >= 0.0) {
                out << std::fixed << std::setprecision(2) << s.avg_gap();
            } else {
                out << "N/A";
            }
            out << ","
                << std::fixed << std::setprecision(2) << s.avg_elapsed() << ","
                << std::fixed << std::setprecision(1) << s.avg_cycles() << "\n";
        }
    }

    out.flush();
    std::cout << "Saved to " << out_csv << "\n";
    return 0;
}
