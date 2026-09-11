const API = {
    keypair: () => fetch("/api/v1/kem/keypair", { method: "POST" }).then(r => r.json()),
    encapsulate: (pk) => fetch("/api/v1/kem/encapsulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ public_key: pk })
    }).then(r => r.json()),
    decapsulate: (ct, sk) => fetch("/api/v1/kem/decapsulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ciphertext: ct, secret_key: sk })
    }).then(r => r.json()),
    benchmark: (iterations) => fetch("/api/v1/benchmark/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ iterations })
    }).then(r => r.json())
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

let state = {
    publicKey: null,
    secretKey: null,
    ciphertext: null,
    sharedSecret: null,
    chart: null
};

function setStatus(id, text, type) {
    const el = $(`#${id}`);
    el.className = `status-bar ${type}`;
    if (type === "loading") {
        el.innerHTML = `<span class="spinner"></span> ${text}`;
    } else {
        el.textContent = text;
    }
}

function truncateB64(val, maxLen = 120) {
    if (!val || val.length <= maxLen) return val || "";
    return val.substring(0, maxLen) + "…";
}

async function generateKeypair() {
    const btn = $("#btn-keypair");
    btn.disabled = true;
    setStatus("kem-status", "Generating keypair…", "loading");

    try {
        const data = await API.keypair();
        if (data.detail) throw new Error(data.detail);

        state.publicKey = data.public_key;
        state.secretKey = data.secret_key;

        $("#out-pk").value = data.public_key;
        $("#out-sk").value = data.secret_key;
        $("#out-ct").value = "";
        $("#out-ss").value = "";
        state.ciphertext = null;
        state.sharedSecret = null;

        setStatus("kem-status", `Keypair generated in ${data.execution_time_us} µs`, "success");
    } catch (e) {
        setStatus("kem-status", `Error: ${e.message}`, "error");
    } finally {
        btn.disabled = false;
    }
}

async function encapsulate() {
    if (!state.publicKey) {
        setStatus("kem-status", "Generate a keypair first", "error");
        return;
    }

    const btn = $("#btn-encap");
    btn.disabled = true;
    setStatus("kem-status", "Encapsulating…", "loading");

    try {
        const data = await API.encapsulate(state.publicKey);
        if (data.detail) throw new Error(data.detail);

        state.ciphertext = data.ciphertext;
        state.sharedSecret = data.shared_secret;

        $("#out-ct").value = data.ciphertext;
        $("#out-ss").value = data.shared_secret;

        setStatus("kem-status", `Encapsulated in ${data.execution_time_us} µs`, "success");
    } catch (e) {
        setStatus("kem-status", `Error: ${e.message}`, "error");
    } finally {
        btn.disabled = false;
    }
}

async function decapsulate() {
    if (!state.ciphertext || !state.secretKey) {
        setStatus("kem-status", "Encapsulate first", "error");
        return;
    }

    const btn = $("#btn-decap");
    btn.disabled = true;
    setStatus("kem-status", "Decapsulating…", "loading");

    try {
        const data = await API.decapsulate(state.ciphertext, state.secretKey);
        if (data.detail) throw new Error(data.detail);

        $("#out-ss").value = data.shared_secret;
        setStatus("kem-status", `Decapsulated in ${data.execution_time_us} µs`, "success");
    } catch (e) {
        setStatus("kem-status", `Error: ${e.message}`, "error");
    } finally {
        btn.disabled = false;
    }
}

async function runBenchmark() {
    const btn = $("#btn-bench");
    const iterations = parseInt($("#bench-iterations").value) || 100;
    btn.disabled = true;
    setStatus("bench-status", `Running ${iterations} iterations…`, "loading");

    try {
        const data = await API.benchmark(iterations);
        if (data.detail) throw new Error(data.detail);

        renderChart(data);
        renderStats(data);
        setStatus("bench-status", `Benchmark complete: ${data.iterations} iterations`, "success");
    } catch (e) {
        setStatus("bench-status", `Error: ${e.message}`, "error");
    } finally {
        btn.disabled = false;
    }
}

function renderChart(data) {
    const ctx = $("#latency-chart").getContext("2d");

    if (state.chart) {
        state.chart.destroy();
    }

    const labels = data.results.map(r => r.algorithm);
    const keygenData = data.results.map(r => r.keygen_us);
    const encapData = data.results.map(r => r.encrypt_or_encap_us);
    const decapData = data.results.map(r => r.decrypt_or_decap_us);

    state.chart = new Chart(ctx, {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Keygen (µs)",
                    data: keygenData,
                    backgroundColor: "rgba(99, 102, 241, 0.8)",
                    borderColor: "rgba(99, 102, 241, 1)",
                    borderWidth: 1,
                    borderRadius: 4
                },
                {
                    label: "Encrypt/Encap (µs)",
                    data: encapData,
                    backgroundColor: "rgba(34, 197, 94, 0.8)",
                    borderColor: "rgba(34, 197, 94, 1)",
                    borderWidth: 1,
                    borderRadius: 4
                },
                {
                    label: "Decrypt/Decap (µs)",
                    data: decapData,
                    backgroundColor: "rgba(245, 158, 11, 0.8)",
                    borderColor: "rgba(245, 158, 11, 1)",
                    borderWidth: 1,
                    borderRadius: 4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: {
                        color: "#94a3b8",
                        font: { family: "'Inter', sans-serif", size: 12 },
                        padding: 16,
                        usePointStyle: true,
                        pointStyleWidth: 12
                    }
                },
                tooltip: {
                    backgroundColor: "#1e293b",
                    titleColor: "#f1f5f9",
                    bodyColor: "#94a3b8",
                    borderColor: "#334155",
                    borderWidth: 1,
                    padding: 12,
                    cornerRadius: 8,
                    callbacks: {
                        label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y.toLocaleString()} µs`
                    }
                }
            },
            scales: {
                x: {
                    ticks: { color: "#94a3b8", font: { size: 12 } },
                    grid: { color: "rgba(51, 65, 85, 0.5)" }
                },
                y: {
                    ticks: {
                        color: "#94a3b8",
                        font: { family: "'JetBrains Mono', monospace", size: 11 },
                        callback: (v) => v.toLocaleString()
                    },
                    grid: { color: "rgba(51, 65, 85, 0.3)" },
                    title: {
                        display: true,
                        text: "Latency (µs)",
                        color: "#64748b",
                        font: { size: 12 }
                    }
                }
            },
            animation: {
                duration: 800,
                easing: "easeOutQuart"
            }
        }
    });
}

function renderStats(data) {
    const container = $("#bench-stats");
    container.innerHTML = "";

    data.results.forEach(r => {
        const html = `
            <div class="stat-card">
                <div class="stat-value">${r.total_us.toLocaleString()}</div>
                <div class="stat-label">${r.algorithm} Total µs</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${r.public_key_bytes}</div>
                <div class="stat-label">${r.algorithm} PK Bytes</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${r.ciphertext_bytes}</div>
                <div class="stat-label">${r.algorithm} CT Bytes</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${r.secret_or_shared_bytes}</div>
                <div class="stat-label">${r.algorithm} SS/Secret Bytes</div>
            </div>
        `;
        container.insertAdjacentHTML("beforeend", html);
    });
}

document.addEventListener("DOMContentLoaded", () => {
    $("#btn-keypair").addEventListener("click", generateKeypair);
    $("#btn-encap").addEventListener("click", encapsulate);
    $("#btn-decap").addEventListener("click", decapsulate);
    $("#btn-bench").addEventListener("click", runBenchmark);
});
