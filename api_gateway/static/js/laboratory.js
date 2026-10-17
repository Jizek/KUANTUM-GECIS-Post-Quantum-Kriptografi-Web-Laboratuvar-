"use strict";

(() => {
    const storageKey = "kuantum-gecis-experiments-v1";
    const titles = {
        "page-overview": ["Algoritma Karşılaştırması", "Genel bakış / Gerçek deney sonuçları"],
        "page-experiment": ["Yeni Deney", "Algoritmaları ve çalışma profilini seçin"],
        "page-comparison": ["Karşılaştırma Detayı", "Grafik, metrik tablosu ve değerlendirme"],
        "page-history": ["Deney Geçmişi", "Kayıtlar, filtreler ve çalışma durumları"],
        "page-reports": ["Raporlar", "Gerçek deney sonuçlarını dışa aktarın"],
        "card-kem": ["Anahtar Kapsülleme", "ML-KEM-768 / İnteraktif laboratuvar"],
        "card-hybrid": ["Hibrit Şifreleme", "ML-KEM-768 + AES-256-GCM / İnteraktif laboratuvar"],
        "card-dsa": ["Dijital İmza", "ML-DSA-65 / İmzalama ve doğrulama"],
        "card-benchmark": ["RSA ve ML-KEM Benchmark", "Mevcut uçtan uca API süre karşılaştırması"]
    };
    const profiles = { balanced: "Dengeli", speed: "Hız", size: "Boyut" };
    const families = { kem: "KEM", signature: "Dijital imza" };
    const algorithms = {
        kem: [["ML-KEM-512", "NIST standardı · Seviye 1"], ["ML-KEM-768", "NIST standardı · Seviye 3"], ["ML-KEM-1024", "NIST standardı · Seviye 5"]],
        signature: [["ML-DSA-65", "NIST standardı · Seviye 3"]]
    };
    let records = [];
    let selectedId = "";
    let metric = "keygen_us";
    let environment = null;
    let busy = false;
    const el = id => document.getElementById(id);
    const number = value => Number(value).toLocaleString("tr-TR", { maximumFractionDigits: 3 });
    const date = value => new Date(value).toLocaleString("tr-TR");
    const latestCompleted = () => records.find(record => record.status === "completed");
    const current = () => records.find(record => record.id === selectedId && record.status === "completed");
    const text = (id, value) => { el(id).textContent = value; };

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
        const title = titles[target];
        if (title) { text("page-title", title[0]); text("page-subtitle", title[1]); }
        document.querySelector(".tab-nav").classList.remove("mobile-open");
        document.querySelector(".mobile-menu-toggle").setAttribute("aria-expanded", "false");
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function selectedFamily() { return document.querySelector('input[name="family"]:checked').value; }
    function selectedAlgorithms() { return [...document.querySelectorAll('input[name="experiment-algorithm"]:checked')].map(node => node.value); }

    function renderAlgorithms(selection) {
        const family = selectedFamily();
        const defaults = selection || (family === "kem" ? ["ML-KEM-768", "ML-KEM-1024"] : ["ML-DSA-65"]);
        const options = [...algorithms[family], [family === "kem" ? "Classic McEliece" : "SLH-DSA", "Henüz desteklenmiyor"]];
        el("experiment-algorithms").replaceChildren(...options.map(([name, description]) => {
            const label = make("label", undefined, "algorithm-option");
            const input = document.createElement("input");
            input.type = "checkbox"; input.name = "experiment-algorithm"; input.value = name;
            input.checked = defaults.includes(name);
            if (description === "Henüz desteklenmiyor") { input.disabled = true; label.classList.add("unavailable"); }
            input.addEventListener("change", renderSummary);
            const span = make("span");
            span.append(make("strong", name), make("small", description));
            label.append(input, span);
            return label;
        }));
        renderSummary();
    }

    function renderSummary() {
        const pairs = [["Aile", families[selectedFamily()]], ["Algoritma", `${selectedAlgorithms().length} seçili`], ["Profil", profiles[el("experiment-profile").value]], ["Tekrar", el("experiment-iterations").value], ["Ortam", environment ? (environment.mode === "real" ? "Gerçek C motoru" : "Mock / gösterim") : "Kontrol ediliyor"]];
        el("experiment-summary").replaceChildren(...pairs.flatMap(([key, value]) => [make("dt", key), make("dd", value)]));
    }

    async function getEnvironment() {
        try {
            const response = await fetch("/api/v1/experiments/environment");
            if (!response.ok) throw new Error();
            environment = await response.json();
            text("environment-mode", environment.mode === "real" ? "Gerçek motor modu" : "Mock modu — gösterim verisi");
            text("environment-detail", `${environment.platform} · ${environment.architecture}. Motor erişimi deney başlatıldığında doğrulanır.`);
        } catch {
            text("environment-mode", "Servise ulaşılamadı");
            text("environment-detail", "API servisini başlatıp sayfayı yenileyin.");
        }
        renderSummary();
    }

    function restore() {
        try {
            const stored = JSON.parse(localStorage.getItem(storageKey) || "[]");
            if (Array.isArray(stored)) records = stored.filter(record => record && typeof record.id === "string" && record.request && Array.isArray(record.request.algorithms) && ["completed", "failed"].includes(record.status) && (record.status === "failed" || Array.isArray(record.data?.results))).slice(0, 100);
        } catch { records = []; }
        selectedId = latestCompleted()?.id || "";
    }

    function save(record) {
        records.unshift(record);
        records = records.slice(0, 100);
        let persisted = true;
        try { localStorage.setItem(storageKey, JSON.stringify(records)); }
        catch { persisted = false; }
        renderAll();
        return persisted;
    }

    async function start(event) {
        event.preventDefault();
        if (busy) return;
        const iterations = Number(el("experiment-iterations").value);
        const chosen = selectedAlgorithms();
        if (!chosen.length || !Number.isInteger(iterations) || iterations < 1 || iterations > 1000) {
            setStatus("experiment-status", "En az bir algoritma ve 1–1000 arasında tekrar sayısı seçin.", "error");
            return;
        }
        const request = { family: selectedFamily(), algorithms: chosen, profile: el("experiment-profile").value, iterations };
        const record = { id: `${request.family === "kem" ? "KEM" : "SIG"}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, date: new Date().toISOString(), request, status: "failed", data: null };
        busy = true; el("experiment-submit").disabled = true;
        setStatus("experiment-status", `${iterations} tekrar çalıştırılıyor…`, "loading");
        const started = performance.now();
        try {
            const response = await fetch("/api/v1/experiments/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) });
            const data = await response.json();
            if (!response.ok) throw new Error("Deney tamamlanamadı. API ve motor bağlantısını kontrol edin.");
            record.status = "completed"; record.data = data;
            record.duration_ms = data.duration_ms;
            selectedId = record.id;
            metric = request.profile === "size" ? "public_key_bytes" : "keygen_us";
            const persisted = save(record);
            setStatus("experiment-status", persisted ? "Deney tamamlandı ve geçmişe eklendi." : "Deney tamamlandı; tarayıcı kaydı kullanılamıyor. Raporu şimdi indirin.", persisted ? "success" : "error");
            if (!persisted) text("comparison-context", "Tarayıcı kaydı kullanılamıyor; sayfayı kapatmadan raporu indirin.");
            navigate("page-comparison");
        } catch {
            record.duration_ms = performance.now() - started;
            record.error = "Deney tamamlanamadı. API ve motor bağlantısını kontrol edin.";
            save(record);
            setStatus("experiment-status", record.error, "error");
        } finally { busy = false; el("experiment-submit").disabled = false; }
    }

    function ordered(record) {
        const key = record.request.profile === "size" ? "public_key_bytes" : "total_us";
        return [...record.data.results].sort((a, b) => a[key] - b[key]);
    }

    function insight(record) {
        const list = ordered(record);
        if (!list.length) return "Ölçüm bulunmuyor.";
        const key = record.request.profile === "size" ? "public_key_bytes" : "total_us";
        const label = key === "total_us" ? "toplam ortalama işlem süresi" : "açık anahtar boyutu";
        const unit = key === "total_us" ? "µs" : "B";
        const mode = record.data.environment.mode === "mock" ? "Mock sonuç; gerçek performans olarak değerlendirmeyin. " : "";
        if (list.length === 1) return `${mode}${list[0].algorithm}: ${number(list[0][key])} ${unit}. Tek algoritma çalıştırıldığı için karşılaştırma yapılmadı.`;
        return `${mode}Bu deneyde en düşük ${label}: ${list[0].algorithm} (${number(list[0][key])} ${unit}). Sonuçlar ${record.data.warmup_iterations || 0} ısınma turundan sonraki ${record.request.iterations} tekrarın ortalamasıdır.`;
    }

    function bars(record, target, field) {
        const maximum = Math.max(...record.data.results.map(row => row[field]), 0.001);
        target.replaceChildren(...ordered(record).map((row, index) => {
            const item = make("div", undefined, "bar-row");
            const track = make("div", undefined, "bar-track");
            const fill = make("div", undefined, `bar-fill ${index % 2 ? "turquoise" : ""}`);
            fill.style.width = `${Math.max(1, row[field] / maximum * 100)}%`;
            track.append(fill);
            item.append(make("strong", row.algorithm), track, make("span", `${number(row[field])} ${field.endsWith("bytes") ? "B" : "µs"}`));
            return item;
        }));
    }

    function renderOverview() {
        text("overview-count", records.length);
        const completed = records.filter(record => record.status === "completed");
        const tested = new Set(completed.flatMap(record => record.data.results.map(row => row.algorithm)));
        text("overview-algorithms", tested.size);
        text("overview-families", `${completed.filter(record => record.request.family === "kem").length} KEM · ${completed.filter(record => record.request.family === "signature").length} imza deneyi`);
        text("overview-status", !records.length ? "Henüz yok" : records[0].status === "completed" ? "Başarılı" : "Başarısız");
        text("overview-date", records.length ? date(records[0].date) : "İlk deneyi başlatın");
        const latest = latestCompleted();
        if (latest) {
            text("overview-environment", `${date(latest.date)} · ${latest.data.environment.mode === "real" ? "Gerçek C motoru" : "Mock modu"} · ${latest.request.iterations} tekrar`);
            el("overview-result").classList.remove("empty-state");
            bars(latest, el("overview-result"), "total_us");
            text("overview-insight", insight(latest));
        }
    }

    function renderSelectors() {
        const completed = records.filter(record => record.status === "completed");
        ["comparison-record", "report-record"].forEach(id => {
            const select = el(id);
            select.replaceChildren(...(completed.length ? completed.map(record => {
                const option = make("option", `${date(record.date)} · ${record.request.algorithms.join(" / ")}`);
                option.value = record.id; return option;
            }) : [make("option", "Henüz tamamlanmış deney yok")]));
            select.value = selectedId;
        });
    }

    function renderComparison() {
        const record = current();
        el("comparison-empty").hidden = !!record;
        el("comparison-content").hidden = !record;
        el("comparison-export").disabled = !record;
        if (!record) return;
        const results = [...record.data.results].sort((a, b) => a.total_us - b.total_us);
        const cards = results.map(row => [row.algorithm, `${number(row.total_us)} µs`]);
        if (results.length > 1 && results[1].total_us > 0) {
            cards.push([`${results[0].algorithm} / ${results[1].algorithm}`, `%${number((1 - results[0].total_us / results[1].total_us) * 100)} daha düşük süre`]);
        } else cards.push(["Doğruluk", "Doğrulandı"]);
        el("comparison-summary").replaceChildren(...cards.map(([label, value]) => {
            const card = make("article", undefined, "card summary-card");
            card.append(make("span", label), make("strong", value)); return card;
        }));
        el("comparison-metrics").querySelector('[data-metric="operation_us"]').textContent = record.request.family === "kem" ? "Kapsülleme" : "İmzalama";
        el("comparison-metrics").querySelector('[data-metric="recovery_us"]').textContent = record.request.family === "kem" ? "Kapsül açma" : "Doğrulama";
        el("comparison-metrics").querySelectorAll("button").forEach(button => button.classList.toggle("active", button.dataset.metric === metric));
        bars(record, el("comparison-bars"), metric);
        el("comparison-table").replaceChildren(...ordered(record).map(row => {
            const tr = make("tr");
            [row.algorithm, `${number(row.public_key_bytes)} B`, `${number(row.output_bytes)} B`, `${number(row.total_us)} µs`, "Tamamlandı"].forEach(value => tr.append(make("td", value)));
            return tr;
        }));
        text("comparison-insight", insight(record));
        text("comparison-context", `${record.request.iterations} tekrar · ${profiles[record.request.profile]} profil · ${record.data.environment.platform} / ${record.data.environment.architecture} · ${record.data.environment.mode === "real" ? "Gerçek motor" : "MOCK"}. Çıktı: ${record.request.family === "kem" ? "KEM şifreli metni" : "dijital imza"}. Bellek ve ağ tüketimi ölçülmedi.`);
    }

    function renderHistory() {
        const query = el("history-search").value.trim().toLocaleLowerCase("tr");
        const rows = records.filter(record => (el("history-family").value === "all" || record.request.family === el("history-family").value) && (el("history-status").value === "all" || record.status === el("history-status").value) && `${record.id} ${record.request.algorithms.join(" ")}`.toLocaleLowerCase("tr").includes(query));
        el("history-empty").hidden = rows.length > 0;
        text("history-empty", records.length ? "Filtrelere uygun deney bulunamadı." : "Henüz deney kaydı yok.");
        el("history-table").replaceChildren(...rows.map(record => {
            const tr = make("tr");
            const values = [record.id, record.request.algorithms.join(" · "), profiles[record.request.profile], date(record.date), `${number(record.duration_ms / 1000)} sn`, record.status === "completed" ? "Tamamlandı" : "Başarısız"];
            const labels = ["Deney", "Algoritmalar", "Profil", "Tarih", "Süre", "Durum"];
            values.forEach((value, index) => { const td = make("td", value); td.dataset.label = labels[index]; if (index === 5) td.className = record.status === "completed" ? "text-success" : "text-danger"; tr.append(td); });
            const action = make("td");
            if (record.status === "completed") {
                const button = make("button", "Aç", "btn btn-secondary");
                button.addEventListener("click", () => { selectedId = record.id; renderSelectors(); renderComparison(); renderReport(); navigate("page-comparison"); });
                action.append(button);
            } else action.append(make("span", "Motor / API bağlantısını kontrol edin.", "muted helper"));
            tr.append(action); return tr;
        }));
    }

    function report(record) {
        // Whitelist metrics: cryptographic payloads are never exported or persisted.
        return { experiment_id: record.id, date: record.date, settings: record.request, warmup_iterations: record.data.warmup_iterations, duration_ms: record.duration_ms, environment: record.data.environment, results: record.data.results, memory_usage: "not measured", network_usage: "not measured" };
    }

    function renderReport() {
        const record = current();
        ["report-json", "report-csv", "report-print"].forEach(id => { el(id).disabled = !record; });
        if (!record) return;
        const preview = el("report-preview");
        preview.classList.remove("empty-state");
        preview.replaceChildren(make("h3", `${families[record.request.family]} deney raporu`), make("p", `${date(record.date)} · ${record.request.iterations} tekrar · ${profiles[record.request.profile]}`), make("p", `Ortam: ${record.data.environment.mode === "real" ? "Gerçek C motoru" : "MOCK / gösterim"}`), make("p", insight(record)));
        record.data.results.forEach(row => preview.append(make("p", `${row.algorithm} — Anahtar: ${number(row.keygen_us)} µs · İşlem: ${number(row.operation_us)} µs · Doğrulama / açma: ${number(row.recovery_us)} µs · PK: ${number(row.public_key_bytes)} B · Çıktı: ${number(row.output_bytes)} B`)));
        preview.append(make("p", `Ölçüm: C motoru işlem süreleri; algoritma başına ${record.data.warmup_iterations || 0} ısınma turu ortalamaya dahil değildir. JSON / Base64 / socket aktarımı hariç. Bellek ve ağ tüketimi ölçülmedi.`));
    }

    function download(format) {
        const record = current();
        if (!record) return;
        let content, mime;
        if (format === "csv") {
            const fields = ["algorithm", "keygen_us", "operation_us", "recovery_us", "total_us", "public_key_bytes", "secret_key_bytes", "output_bytes", "correctness"];
            const quote = value => `"${String(value).replaceAll('"', '""')}"`;
            const metadata = [["experiment_id", record.id], ["date", record.date], ["family", record.request.family], ["profile", record.request.profile], ["iterations", record.request.iterations], ["warmup_iterations", record.data.warmup_iterations || 0], ["engine_mode", record.data.environment.mode], ["memory_usage", "not measured"], ["network_usage", "not measured"]];
            content = "\uFEFF" + [...metadata.map(row => row.map(quote).join(",")), "", fields.join(","), ...record.data.results.map(row => fields.map(key => quote(row[key])).join(","))].join("\r\n");
            mime = "text/csv;charset=utf-8";
        } else { content = JSON.stringify(report(record), null, 2); mime = "application/json"; }
        const url = URL.createObjectURL(new Blob([content], { type: mime }));
        const link = make("a"); link.href = url; link.download = `${record.id}.${format}`; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function renderAll() { renderOverview(); renderSelectors(); renderComparison(); renderHistory(); renderReport(); }

    document.addEventListener("DOMContentLoaded", () => {
        restore(); renderAlgorithms(); renderAll(); getEnvironment();
        document.querySelector(".mobile-menu-toggle").addEventListener("click", event => {
            const open = document.querySelector(".tab-nav").classList.toggle("mobile-open");
            event.currentTarget.setAttribute("aria-expanded", String(open));
        });
        document.querySelectorAll(".tab-btn").forEach(button => button.addEventListener("click", () => navigate(button.dataset.tab)));
        document.querySelectorAll("[data-navigate]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.navigate)));
        document.querySelectorAll('input[name="family"]').forEach(input => input.addEventListener("change", () => renderAlgorithms()));
        ["experiment-profile", "experiment-iterations"].forEach(id => el(id).addEventListener("input", renderSummary));
        el("experiment-form").addEventListener("submit", start);
        el("quick-start").addEventListener("click", () => { document.querySelector('input[name="family"][value="kem"]').checked = true; renderAlgorithms([...document.querySelectorAll('input[name="quick-algorithm"]:checked')].map(node => node.value)); navigate("page-experiment"); });
        ["history-search", "history-family", "history-status"].forEach(id => el(id).addEventListener("input", renderHistory));
        ["comparison-record", "report-record"].forEach(id => el(id).addEventListener("change", () => { selectedId = el(id).value; renderSelectors(); renderComparison(); renderReport(); }));
        el("comparison-metrics").querySelectorAll("button").forEach(button => button.addEventListener("click", () => { metric = button.dataset.metric; el("comparison-metrics").querySelectorAll("button").forEach(node => node.classList.toggle("active", node === button)); renderComparison(); }));
        el("comparison-export").addEventListener("click", () => download("json"));
        el("report-json").addEventListener("click", () => download("json"));
        el("report-csv").addEventListener("click", () => download("csv"));
        el("report-print").addEventListener("click", () => window.print());
    });
})();
