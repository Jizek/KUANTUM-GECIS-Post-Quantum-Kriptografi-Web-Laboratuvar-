"use strict";

(() => {
    const storageKey = "kuantum-gecis-experiments-v2";

    function titles(tab) {
        const map = {
            "page-overview": ["page_title_overview", "page_sub_overview"],
            "page-experiment": ["page_title_experiment", "page_sub_experiment"],
            "page-comparison": ["page_title_comparison", "page_sub_comparison"],
            "page-history": ["page_title_history", "page_sub_history"],
            "page-reports": ["page_title_reports", "page_sub_reports"],
            "card-kem": ["page_title_kem", "page_sub_kem"],
            "card-hybrid": ["page_title_hybrid", "page_sub_hybrid"],
            "card-dsa": ["page_title_dsa", "page_sub_dsa"],
            "card-benchmark": ["page_title_bench", "page_sub_bench"]
        };
        return map[tab] || null;
    }

    function profileLabel(key) {
        return I18N.t("profile_" + key) || key;
    }

    function familyLabel(key) {
        return key === "kem" ? I18N.t("family_kem") : I18N.t("family_sig");
    }

    const algorithms = {
        kem: [["ML-KEM-512", "nist_level1"], ["ML-KEM-768", "nist_level3"], ["ML-KEM-1024", "nist_level5"]],
        signature: [["ML-DSA-65", "nist_level3"]]
    };

    let records = [];
    let selectedId = "";
    let metric = "keygen_us";
    let environment = null;
    let busy = false;

    const el = id => document.getElementById(id);
    const number = value => I18N.fmt(Number(value));
    const date = value => new Date(value).toLocaleString(I18N.getLang() === "tr" ? "tr-TR" : "en-US");

    function getCompleted(list) {
        const arr = list || records;
        return arr.filter(r => r && r.status === "completed" && Array.isArray(r.results) && r.results.length > 0);
    }

    function getTestedAlgorithms(list) {
        const set = new Set();
        getCompleted(list).forEach(r => {
            r.results.forEach(res => {
                if (res && res.algorithm) set.add(res.algorithm);
            });
        });
        return set;
    }

    function getKemCount(list) {
        return getCompleted(list).filter(r => r.family === "kem").length;
    }

    function getSigCount(list) {
        return getCompleted(list).filter(r => r.family === "signature").length;
    }

    function getLastRun(list) {
        const arr = list || records;
        return arr.length > 0 ? arr[0] : null;
    }

    function getLatestComparison(list) {
        return getCompleted(list)[0] || null;
    }

    function current() {
        return getCompleted().find(record => record.id === selectedId) || null;
    }

    function text(id, value) {
        const target = el(id);
        if (target) target.textContent = value;
    }

    function make(tag, content, className) {
        const node = document.createElement(tag);
        if (content !== undefined) node.textContent = content;
        if (className) node.className = className;
        return node;
    }

    function navigate(target) {
        document.querySelectorAll(".tab-pane").forEach(node => node.classList.toggle("active", node.id === target));
        document.querySelectorAll(".tab-btn").forEach(node => node.classList.toggle("active", node.dataset.tab === target));
        document.querySelectorAll(".tab-btn").forEach(node => {
            if (node.dataset.tab === target) node.setAttribute("aria-current", "page");
            else node.removeAttribute("aria-current");
        });
        const t = titles(target);
        if (t) { text("page-title", I18N.t(t[0])); text("page-subtitle", I18N.t(t[1])); }
        const tabNav = document.querySelector(".tab-nav");
        if (tabNav) tabNav.classList.remove("mobile-open");
        const toggle = document.querySelector(".mobile-menu-toggle");
        if (toggle) toggle.setAttribute("aria-expanded", "false");
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function selectedFamily() {
        const checked = document.querySelector('input[name="family"]:checked');
        return checked ? checked.value : "kem";
    }

    function selectedAlgorithms() {
        return [...document.querySelectorAll('input[name="experiment-algorithm"]:checked:not(:disabled)')].map(node => node.value);
    }

    function renderAlgorithms(selection) {
        const family = selectedFamily();
        const defaults = selection || (family === "kem" ? ["ML-KEM-768", "ML-KEM-1024"] : ["ML-DSA-65"]);
        const unavailableName = family === "kem" ? "Classic McEliece" : "SLH-DSA";
        const options = [...algorithms[family], [unavailableName, "unavailable"]];
        const container = el("experiment-algorithms");
        if (!container) return;
        container.replaceChildren(...options.map(([name, descKey]) => {
            const label = make("label", undefined, "algorithm-option");
            const input = document.createElement("input");
            input.type = "checkbox"; input.name = "experiment-algorithm"; input.value = name;
            input.checked = defaults.includes(name);
            if (descKey === "unavailable") { input.disabled = true; label.classList.add("unavailable"); }
            input.addEventListener("change", renderSummary);
            const span = make("span");
            span.append(make("strong", name), make("small", I18N.t(descKey)));
            label.append(input, span);
            return label;
        }));
        renderSummary();
    }

    function renderSummary() {
        const envLabel = environment
            ? (environment.mode === "real" ? I18N.t("exp_env_real") : I18N.t("exp_env_mock"))
            : I18N.t("exp_env_checking2");

        const pairs = [
            [I18N.t("exp_summary_family"), familyLabel(selectedFamily())],
            [I18N.t("exp_summary_algo"), `${selectedAlgorithms().length} ${I18N.t("exp_summary_selected")}`],
            [I18N.t("exp_summary_profile"), profileLabel(el("experiment-profile").value)],
            [I18N.t("exp_summary_iter"), el("experiment-iterations").value],
            [I18N.t("exp_summary_env"), envLabel]
        ];
        const target = el("experiment-summary");
        if (target) target.replaceChildren(...pairs.flatMap(([key, value]) => [make("dt", key), make("dd", value)]));
    }

    async function getEnvironment() {
        try {
            const response = await fetch("/api/v1/experiments/environment");
            if (!response.ok) throw new Error();
            environment = await response.json();
            text("environment-mode", environment.mode === "real" ? I18N.t("env_real") : I18N.t("env_mock"));
            text("environment-detail", I18N.t("env_detail", { platform: environment.platform, arch: environment.architecture }));
            if (typeof updateEngineBadge === "function") updateEngineBadge(environment.mode);
        } catch {
            text("environment-mode", I18N.t("env_unreachable"));
            text("environment-detail", I18N.t("env_unreachable_detail"));
        }
        renderSummary();
    }

    function restore() {
        let raw = null;
        try {
            raw = localStorage.getItem(storageKey);
            if (!raw) {
                const legacyRaw = localStorage.getItem("kuantum-gecis-experiments-v1");
                if (legacyRaw) {
                    raw = legacyRaw;
                    localStorage.removeItem("kuantum-gecis-experiments-v1");
                }
            }
        } catch {
            raw = null;
        }

        let parsed = [];
        if (raw) {
            try {
                parsed = JSON.parse(raw);
            } catch {
                parsed = [];
            }
        }

        if (!Array.isArray(parsed)) {
            parsed = [];
        }

        const cleaned = [];
        for (const item of parsed) {
            if (!item || typeof item !== "object") continue;
            const id = typeof item.id === "string" ? item.id : "";
            if (!id) continue;
            const status = item.status === "completed" ? "completed" : item.status === "failed" ? "failed" : "";
            if (!status) continue;

            let sourceResults = null;
            if (Array.isArray(item.results)) {
                sourceResults = item.results;
            } else if (item.data && Array.isArray(item.data.results)) {
                sourceResults = item.data.results;
            }

            if (status === "completed") {
                if (!Array.isArray(sourceResults) || sourceResults.length === 0) {
                    continue;
                }
            } else {
                sourceResults = [];
            }

            const createdAt = typeof item.createdAt === "string" ? item.createdAt : typeof item.date === "string" ? item.date : new Date().toISOString();
            const family = item.family || item.request?.family || (id.startsWith("SIG") ? "signature" : "kem");
            const profile = item.profile || item.request?.profile || "balanced";
            const iterations = Number(item.iterations || item.request?.iterations || 10);
            const engineMode = item.engineMode || item.data?.environment?.mode || "real";
            const durationMs = Number(item.durationMs || item.duration_ms || 0);
            const algorithms = Array.isArray(item.algorithms) ? item.algorithms : Array.isArray(item.request?.algorithms) ? item.request.algorithms : sourceResults.map(r => r.algorithm);

            const normalizedResults = sourceResults.map(r => {
                const op = Number(r.encap_us ?? r.operation_us ?? 0);
                const rec = Number(r.decap_us ?? r.recovery_us ?? 0);
                const out = Number(r.ciphertext_bytes ?? r.output_bytes ?? 0);
                const pk = Number(r.public_key_bytes ?? 0);
                const sk = Number(r.secret_key_bytes ?? 0);
                const tot = Number(r.total_us ?? (r.keygen_us + op + rec));
                const ss = Number(r.shared_secret_bytes ?? (family === "kem" ? 32 : 0));
                return {
                    algorithm: String(r.algorithm),
                    keygen_us: Number(r.keygen_us ?? 0),
                    encap_us: op,
                    decap_us: rec,
                    total_us: tot,
                    public_key_bytes: pk,
                    ciphertext_bytes: out,
                    shared_secret_bytes: ss,
                    operation_us: op,
                    recovery_us: rec,
                    output_bytes: out,
                    secret_key_bytes: sk
                };
            });

            cleaned.push({
                id,
                createdAt,
                family,
                profile,
                iterations,
                engineMode,
                durationMs,
                status,
                results: normalizedResults,
                algorithms
            });
        }

        records = cleaned.slice(0, 100);
        try {
            localStorage.setItem(storageKey, JSON.stringify(records));
        } catch {}

        const latest = getLatestComparison();
        selectedId = latest ? latest.id : "";
    }

    function save(record) {
        records.unshift(record);
        records = records.slice(0, 100);
        let persisted = true;
        try {
            localStorage.setItem(storageKey, JSON.stringify(records));
        } catch {
            persisted = false;
        }
        renderAll();
        return persisted;
    }

    function setStatus(id, message, type) {
        const e = el(id);
        if (!e) return;
        e.className = `status-bar ${type}`;
        if (type === "loading") {
            e.innerHTML = `<span class="spinner"></span> ${message}`;
        } else {
            e.textContent = message;
        }
    }

    async function start(event) {
        event.preventDefault();
        if (busy) return;
        const iterations = Number(el("experiment-iterations").value);
        const chosen = selectedAlgorithms();
        if (!chosen.length || !Number.isInteger(iterations) || iterations < 1 || iterations > 1000) {
            setStatus("experiment-status", I18N.t("exp_error_params"), "error");
            return;
        }
        const family = selectedFamily();
        const profile = el("experiment-profile").value;
        const request = { family, algorithms: chosen, profile, iterations };
        busy = true;
        el("experiment-submit").disabled = true;
        setStatus("experiment-status", I18N.t("exp_running", { n: iterations }), "loading");
        const started = performance.now();
        try {
            const response = await fetch("/api/v1/experiments/run", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(request)
            });
            const data = await response.json();
            if (!response.ok) throw new Error(I18N.t("exp_fail"));

            const engineMode = String(data.environment?.mode || environment?.mode || "real");
            if (data.environment && typeof updateEngineBadge === "function") {
                updateEngineBadge(data.environment.mode);
            }

            const results = (data.results || []).map(r => {
                const op = Number(r.operation_us ?? r.encap_us ?? 0);
                const rec = Number(r.recovery_us ?? r.decap_us ?? 0);
                const out = Number(r.output_bytes ?? r.ciphertext_bytes ?? 0);
                const pk = Number(r.public_key_bytes ?? 0);
                const sk = Number(r.secret_key_bytes ?? 0);
                const tot = Number(r.total_us ?? (r.keygen_us + op + rec));
                const ss = Number(r.shared_secret_bytes ?? (family === "kem" ? 32 : 0));
                return {
                    algorithm: String(r.algorithm),
                    keygen_us: Number(r.keygen_us ?? 0),
                    encap_us: op,
                    decap_us: rec,
                    total_us: tot,
                    public_key_bytes: pk,
                    ciphertext_bytes: out,
                    shared_secret_bytes: ss,
                    operation_us: op,
                    recovery_us: rec,
                    output_bytes: out,
                    secret_key_bytes: sk
                };
            });

            const record = {
                id: `${family === "kem" ? "KEM" : "SIG"}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                createdAt: new Date().toISOString(),
                family,
                profile,
                iterations,
                engineMode,
                durationMs: Number(data.duration_ms ?? (performance.now() - started)),
                status: "completed",
                results,
                algorithms: chosen
            };

            selectedId = record.id;
            metric = profile === "size" ? "public_key_bytes" : "keygen_us";
            const persisted = save(record);
            setStatus("experiment-status", persisted ? I18N.t("exp_done") : I18N.t("exp_done_no_persist"), persisted ? "success" : "error");
            if (!persisted) text("comparison-context", I18N.t("persist_fail"));
            navigate("page-comparison");
        } catch {
            const record = {
                id: `${family === "kem" ? "KEM" : "SIG"}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                createdAt: new Date().toISOString(),
                family,
                profile,
                iterations,
                engineMode: String(environment?.mode || "real"),
                durationMs: Number(performance.now() - started),
                status: "failed",
                results: [],
                algorithms: chosen
            };
            save(record);
            setStatus("experiment-status", I18N.t("exp_fail"), "error");
        } finally {
            busy = false;
            el("experiment-submit").disabled = false;
        }
    }

    function ordered(record) {
        const key = record.profile === "size" ? "public_key_bytes" : "total_us";
        return [...record.results].sort((a, b) => a[key] - b[key]);
    }

    function insight(record) {
        const list = ordered(record);
        if (!list.length) return I18N.t("insight_no_data");
        const key = record.profile === "size" ? "public_key_bytes" : "total_us";
        const label = key === "total_us" ? I18N.t("insight_label_time") : I18N.t("insight_label_size");
        const unit = key === "total_us" ? "µs" : "B";
        const mode = record.engineMode === "mock" ? I18N.t("insight_mock_prefix") : "";
        if (list.length === 1) return mode + I18N.t("insight_single", { algo: list[0].algorithm, val: number(list[0][key]), unit });
        return mode + I18N.t("insight_multi", {
            label,
            algo: list[0].algorithm,
            val: number(list[0][key]),
            unit,
            warmup: 1,
            iters: record.iterations
        });
    }

    function bars(record, target, field) {
        const maximum = Math.max(...record.results.map(row => row[field] || 0), 0.001);
        target.replaceChildren(...ordered(record).map((row, index) => {
            const item = make("div", undefined, "bar-row");
            const track = make("div", undefined, "bar-track");
            const fill = make("div", undefined, `bar-fill ${index % 2 ? "turquoise" : ""}`);
            fill.style.width = `${Math.max(1, (row[field] || 0) / maximum * 100)}%`;
            track.append(fill);
            item.append(make("strong", row.algorithm), track, make("span", `${number(row[field] || 0)} ${field.endsWith("bytes") ? "B" : "µs"}`));
            return item;
        }));
    }

    function renderOverview() {
        text("overview-count", I18N.fmt(records.length, { maximumFractionDigits: 0 }));

        const completed = getCompleted();
        const tested = getTestedAlgorithms();
        text("overview-algorithms", I18N.fmt(tested.size, { maximumFractionDigits: 0 }));

        const kemCount = getKemCount();
        const sigCount = getSigCount();
        if (!completed.length) {
            text("overview-families", I18N.t("overview_algo_sub"));
        } else {
            text("overview-families", `${I18N.t("overview_kem_count", { n: kemCount })} · ${I18N.t("overview_sig_count", { n: sigCount })}`);
        }

        const lastRun = getLastRun();
        if (!lastRun) {
            text("overview-status", I18N.t("overview_last_none"));
            text("overview-date", I18N.t("overview_last_sub"));
        } else {
            text("overview-status", lastRun.status === "completed" ? I18N.t("hist_status_done2") : I18N.t("hist_status_fail2"));
            text("overview-date", date(lastRun.createdAt));
        }

        const latest = getLatestComparison();
        const resultBox = el("overview-result");
        if (!latest) {
            text("overview-environment", I18N.t("overview_no_result"));
            resultBox.className = "mini-results empty-state";
            resultBox.textContent = I18N.t("overview_empty_result");
            text("overview-insight", I18N.t("overview_insight_placeholder"));
        } else {
            const modeLabel = latest.engineMode === "real" ? I18N.t("overview_last_real") : I18N.t("overview_last_mock");
            text("overview-environment", `${date(latest.createdAt)} · ${modeLabel} · ${latest.iterations} ${I18N.t("exp_summary_iter").toLowerCase()}`);
            resultBox.className = "mini-results";
            const res = ordered(latest);
            if (res.length === 1) {
                const singleCard = make("div", undefined, "single-value-card");
                const algoSpan = make("span", res[0].algorithm, "single-value-algo");
                const valStrong = make("strong", `${number(res[0].total_us)} µs`, "single-value-latency");
                singleCard.append(algoSpan, valStrong);
                resultBox.replaceChildren(singleCard);
            } else {
                bars(latest, resultBox, "total_us");
            }
            text("overview-insight", insight(latest));
        }
    }

    function renderSelectors() {
        const completed = getCompleted();
        ["comparison-record", "report-record"].forEach(id => {
            const select = el(id);
            if (!select) return;
            select.replaceChildren(...(completed.length ? completed.map(record => {
                const algos = record.algorithms && record.algorithms.length ? record.algorithms : record.results.map(r => r.algorithm);
                const option = make("option", `${date(record.createdAt)} · ${algos.join(" / ")}`);
                option.value = record.id;
                return option;
            }) : [make("option", I18N.t("comp_no_select"))]));
            select.value = selectedId;
        });
    }

    function renderComparison() {
        const record = current();
        el("comparison-empty").hidden = !!record;
        el("comparison-content").hidden = !record;
        el("comparison-export").disabled = !record;
        if (!record) return;
        const results = [...record.results].sort((a, b) => a.total_us - b.total_us);
        const cards = results.map(row => [row.algorithm, `${number(row.total_us)} µs`]);
        if (results.length > 1 && results[1].total_us > 0) {
            cards.push([`${results[0].algorithm} / ${results[1].algorithm}`, `${number((1 - results[0].total_us / results[1].total_us) * 100)}% ${I18N.t("comp_perf_helper").split("·")[0].trim().toLowerCase()}`]);
        } else {
            cards.push([I18N.t("comp_accuracy"), I18N.t("comp_accuracy")]);
        }
        el("comparison-summary").replaceChildren(...cards.map(([label, value]) => {
            const card = make("article", undefined, "card summary-card");
            card.append(make("span", label), make("strong", value));
            return card;
        }));
        if (record.family === "kem") {
            el("comparison-metrics").querySelector('[data-metric="operation_us"]').textContent = I18N.t("comp_metric_encap");
            el("comparison-metrics").querySelector('[data-metric="recovery_us"]').textContent = I18N.t("comp_metric_decap");
        } else {
            el("comparison-metrics").querySelector('[data-metric="operation_us"]').textContent = I18N.t("comp_metric_sign");
            el("comparison-metrics").querySelector('[data-metric="recovery_us"]').textContent = I18N.t("comp_metric_verify");
        }
        el("comparison-metrics").querySelectorAll("button").forEach(button => button.classList.toggle("active", button.dataset.metric === metric));
        bars(record, el("comparison-bars"), metric);
        el("comparison-table").replaceChildren(...ordered(record).map(row => {
            const tr = make("tr");
            [row.algorithm, `${number(row.public_key_bytes)} B`, `${number(row.ciphertext_bytes || row.output_bytes)} B`, `${number(row.total_us)} µs`, I18N.t("comp_status_done")].forEach(value => tr.append(make("td", value)));
            return tr;
        }));
        text("comparison-insight", insight(record));
        const modeStr = record.engineMode === "real" ? I18N.t("exp_mode_real") : I18N.t("exp_mode_mock");
        const outputStr = record.family === "kem" ? I18N.t("exp_output_kem") : I18N.t("exp_output_sig");
        text("comparison-context", I18N.t("exp_context", {
            iters: record.iterations,
            profile: profileLabel(record.profile),
            platform: environment?.platform || "Linux",
            arch: environment?.architecture || "x86_64",
            mode: modeStr,
            output: outputStr
        }));
    }

    function renderHistory() {
        const query = el("history-search").value.trim().toLocaleLowerCase(I18N.getLang() === "tr" ? "tr" : "en");
        const famFilter = el("history-family").value;
        const statFilter = el("history-status").value;

        const rows = records.filter(record => {
            if (famFilter !== "all" && record.family !== famFilter) return false;
            if (statFilter !== "all" && record.status !== statFilter) return false;
            const algos = record.algorithms && record.algorithms.length ? record.algorithms : record.results.map(r => r.algorithm);
            const searchStr = `${record.id} ${algos.join(" ")}`.toLocaleLowerCase(I18N.getLang() === "tr" ? "tr" : "en");
            return searchStr.includes(query);
        });

        el("history-empty").hidden = rows.length > 0;
        text("history-empty", records.length ? I18N.t("hist_no_match") : I18N.t("hist_empty"));

        const labels = [
            I18N.t("hist_col_exp"),
            I18N.t("hist_col_algo"),
            I18N.t("hist_col_profile"),
            I18N.t("hist_col_date"),
            I18N.t("hist_col_duration"),
            I18N.t("hist_col_status")
        ];

        el("history-table").replaceChildren(...rows.map(record => {
            const tr = make("tr");
            const algos = record.algorithms && record.algorithms.length ? record.algorithms : record.results.map(r => r.algorithm);
            const values = [
                record.id,
                algos.join(" · "),
                profileLabel(record.profile),
                date(record.createdAt),
                `${number(record.durationMs / 1000)} ${I18N.t("hist_duration_unit")}`,
                record.status === "completed" ? I18N.t("hist_status_done2") : I18N.t("hist_status_fail2")
            ];
            values.forEach((value, index) => {
                const td = make("td", value);
                td.dataset.label = labels[index];
                if (index === 5) td.className = record.status === "completed" ? "text-success" : "text-danger";
                tr.append(td);
            });
            const action = make("td");
            if (record.status === "completed") {
                const button = make("button", I18N.t("hist_open_btn"), "btn btn-secondary");
                button.addEventListener("click", () => {
                    selectedId = record.id;
                    renderSelectors();
                    renderComparison();
                    renderReport();
                    navigate("page-comparison");
                });
                action.append(button);
            } else {
                action.append(make("span", I18N.t("hist_engine_err"), "muted helper"));
            }
            tr.append(action);
            return tr;
        }));
    }

    function report(record) {
        const algos = record.algorithms && record.algorithms.length ? record.algorithms : record.results.map(r => r.algorithm);
        return {
            experiment_id: record.id,
            date: record.createdAt,
            settings: {
                family: record.family,
                algorithms: algos,
                profile: record.profile,
                iterations: record.iterations
            },
            warmup_iterations: 1,
            duration_ms: record.durationMs,
            environment: {
                mode: record.engineMode,
                platform: environment?.platform || "Linux",
                architecture: environment?.architecture || "x86_64"
            },
            results: record.results,
            memory_usage: "not measured",
            network_usage: "not measured"
        };
    }

    function renderReport() {
        const record = current();
        ["report-json", "report-csv", "report-print"].forEach(id => { el(id).disabled = !record; });
        if (!record) return;
        const preview = el("report-preview");
        preview.classList.remove("empty-state");
        const titleKey = record.family === "kem" ? "report_title_kem" : "report_title_sig";
        const envStr = record.engineMode === "real" ? I18N.t("report_env_real") : I18N.t("report_env_mock");
        preview.replaceChildren(
            make("h3", I18N.t(titleKey)),
            make("p", `${date(record.createdAt)} · ${record.iterations} ${I18N.t("exp_summary_iter").toLowerCase()} · ${profileLabel(record.profile)}`),
            make("p", `${I18N.t("exp_summary_env")}: ${envStr}`),
            make("p", insight(record))
        );
        record.results.forEach(row => preview.append(make("p", I18N.t("report_algo_line", {
            algo: row.algorithm,
            keygen: number(row.keygen_us),
            op: number(row.encap_us ?? row.operation_us ?? 0),
            rec: number(row.decap_us ?? row.recovery_us ?? 0),
            pk: number(row.public_key_bytes),
            out: number(row.ciphertext_bytes ?? row.output_bytes ?? 0)
        }))));
        preview.append(make("p", I18N.t("report_footer", { warmup: 1 })));
    }

    function download(format) {
        const record = current();
        if (!record) return;
        let content, mime;
        if (format === "csv") {
            const fields = ["algorithm", "keygen_us", "operation_us", "recovery_us", "total_us", "public_key_bytes", "secret_key_bytes", "output_bytes", "shared_secret_bytes"];
            const quote = value => `"${String(value).replaceAll('"', '""')}"`;
            const metadata = [
                ["experiment_id", record.id],
                ["date", record.createdAt],
                ["family", record.family],
                ["profile", record.profile],
                ["iterations", record.iterations],
                ["warmup_iterations", 1],
                ["engine_mode", record.engineMode],
                ["memory_usage", "not measured"],
                ["network_usage", "not measured"]
            ];
            content = "\uFEFF" + [
                ...metadata.map(row => row.map(quote).join(",")),
                "",
                fields.join(","),
                ...record.results.map(row => fields.map(key => quote(row[key] ?? "")).join(","))
            ].join("\r\n");
            mime = "text/csv;charset=utf-8";
        } else {
            content = JSON.stringify(report(record), null, 2);
            mime = "application/json";
        }
        const url = URL.createObjectURL(new Blob([content], { type: mime }));
        const link = make("a");
        link.href = url;
        link.download = `${record.id}.${format}`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function renderAll() {
        renderOverview();
        renderSelectors();
        renderComparison();
        renderHistory();
        renderReport();
    }

    function refreshDynamic() {
        I18N.applyAll();
        const activeBtn = document.querySelector(".tab-btn.active");
        if (activeBtn) {
            const t = titles(activeBtn.dataset.tab);
            if (t) { text("page-title", I18N.t(t[0])); text("page-subtitle", I18N.t(t[1])); }
        }
        renderAlgorithms();
        renderSummary();
        renderAll();
        if (environment) {
            text("environment-mode", environment.mode === "real" ? I18N.t("env_real") : I18N.t("env_mock"));
            text("environment-detail", I18N.t("env_detail", { platform: environment.platform, arch: environment.architecture }));
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        restore();
        renderAlgorithms();
        renderAll();
        getEnvironment();

        const toggleBtn = document.querySelector(".mobile-menu-toggle");
        if (toggleBtn) {
            toggleBtn.addEventListener("click", event => {
                const open = document.querySelector(".tab-nav").classList.toggle("mobile-open");
                event.currentTarget.setAttribute("aria-expanded", String(open));
            });
        }

        document.querySelectorAll(".tab-btn").forEach(button => button.addEventListener("click", () => navigate(button.dataset.tab)));
        document.querySelectorAll("[data-navigate]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.navigate)));
        document.querySelectorAll('input[name="family"]').forEach(input => input.addEventListener("change", () => renderAlgorithms()));
        ["experiment-profile", "experiment-iterations"].forEach(id => {
            const inputEl = el(id);
            if (inputEl) inputEl.addEventListener("input", renderSummary);
        });

        const formEl = el("experiment-form");
        if (formEl) formEl.addEventListener("submit", start);

        const quickBtn = el("quick-start");
        if (quickBtn) {
            quickBtn.addEventListener("click", () => {
                const kemRadio = document.querySelector('input[name="family"][value="kem"]');
                if (kemRadio) kemRadio.checked = true;
                renderAlgorithms([...document.querySelectorAll('input[name="quick-algorithm"]:checked')].map(node => node.value));
                navigate("page-experiment");
            });
        }

        ["history-search", "history-family", "history-status"].forEach(id => {
            const inputEl = el(id);
            if (inputEl) inputEl.addEventListener("input", renderHistory);
        });

        ["comparison-record", "report-record"].forEach(id => {
            const selEl = el(id);
            if (selEl) {
                selEl.addEventListener("change", () => {
                    selectedId = selEl.value;
                    renderSelectors();
                    renderComparison();
                    renderReport();
                });
            }
        });

        const metricsEl = el("comparison-metrics");
        if (metricsEl) {
            metricsEl.querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
                metric = button.dataset.metric;
                metricsEl.querySelectorAll("button").forEach(node => node.classList.toggle("active", node === button));
                renderComparison();
            }));
        }

        const compExpBtn = el("comparison-export");
        if (compExpBtn) compExpBtn.addEventListener("click", () => download("json"));

        const repJsonBtn = el("report-json");
        if (repJsonBtn) repJsonBtn.addEventListener("click", () => download("json"));

        const repCsvBtn = el("report-csv");
        if (repCsvBtn) repCsvBtn.addEventListener("click", () => download("csv"));

        const repPrintBtn = el("report-print");
        if (repPrintBtn) repPrintBtn.addEventListener("click", () => window.print());

        window.addEventListener("pqc-lang-change", refreshDynamic);
    });
})();
