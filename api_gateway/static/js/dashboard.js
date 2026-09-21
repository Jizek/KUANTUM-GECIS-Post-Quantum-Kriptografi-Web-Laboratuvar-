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
    }).then(r => r.json()),
    hybridEncrypt: (plaintext) => fetch("/api/v1/hybrid/encrypt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plaintext })
    }).then(r => r.json()),
    hybridDecrypt: (data) => fetch("/api/v1/hybrid/decrypt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
    }).then(r => r.json())
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

let state = {
    publicKey: null,
    secretKey: null,
    ciphertext: null,
    sharedSecret: null,
    chart: null,
    hybrid: {
        kemCiphertext: null,
        secretKey: null,
        aesCiphertext: null,
        nonce: null,
        tag: null,
    }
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

        console.log(data);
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

    const algorithms = ["RSA-2048", "ML-KEM-512", "ML-KEM-768", "ML-KEM-1024"];
    const resultMap = {};
    (data.results || []).forEach(r => {
        resultMap[r.algorithm] = r;
    });

    const keygenData = algorithms.map(alg => (resultMap[alg] ? resultMap[alg].keygen_us : 0));
    const encapData = algorithms.map(alg => (resultMap[alg] ? resultMap[alg].encrypt_or_encap_us : 0));
    const decapData = algorithms.map(alg => (resultMap[alg] ? resultMap[alg].decrypt_or_decap_us : 0));

    state.chart = new Chart(ctx, {
        type: "bar",
        data: {
            labels: algorithms,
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
                        label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y.toLocaleString()} µs`,
                        afterBody: (items) => {
                            if (!items.length) return "";
                            const alg = algorithms[items[0].dataIndex];
                            const r = resultMap[alg];
                            if (!r) return "";
                            return `\nTotal: ${r.total_us} µs | PK: ${r.public_key_bytes} B | CT: ${r.ciphertext_bytes} B | SS: ${r.secret_or_shared_bytes} B`;
                        }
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
    const algoCardMap = {
        "RSA-2048": { valId: "val-rsa", cardId: "card-rsa" },
        "ML-KEM-512": { valId: "val-mlkem512", cardId: "card-mlkem512" },
        "ML-KEM-768": { valId: "val-mlkem768", cardId: "card-mlkem768" },
        "ML-KEM-1024": { valId: "val-mlkem1024", cardId: "card-mlkem1024" }
    };

    (data.results || []).forEach(r => {
        const mapping = algoCardMap[r.algorithm];
        if (mapping) {
            const el = $(`#${mapping.valId}`) || $(`#${mapping.cardId} .stat-value`);
            if (el) {
                el.textContent = `${r.total_us.toLocaleString()} µs`;
            }
            const sub = $(`#${mapping.cardId} .stat-sub`);
            if (sub) {
                sub.textContent = `PK: ${r.public_key_bytes} B | CT: ${r.ciphertext_bytes} B | SS: ${r.secret_or_shared_bytes} B`;
            }
        }
    });

    const tbody = $("#benchmark-tbody");
    if (!tbody) return;

    tbody.innerHTML = data.results.map(r => `
        <tr id="row-${r.algorithm.toLowerCase().replace(/[^a-z0-9]/g, '')}">
            <td class="algo-cell"><span class="algo-tag ${r.algorithm.startsWith('ML-KEM') ? 'algo-tag-pqc' : 'algo-tag-classic'}">${r.algorithm}</span></td>
            <td class="num-cell val-total">${r.total_us.toLocaleString()}</td>
            <td class="num-cell">${r.keygen_us.toLocaleString()}</td>
            <td class="num-cell">${r.encrypt_or_encap_us.toLocaleString()}</td>
            <td class="num-cell">${r.decrypt_or_decap_us.toLocaleString()}</td>
            <td class="num-cell">${r.public_key_bytes}</td>
            <td class="num-cell">${r.ciphertext_bytes}</td>
            <td class="num-cell">${r.secret_or_shared_bytes}</td>
        </tr>
    `).join("");
}

function initBenchmarkChart() {
    renderChart({
        results: [
            { algorithm: "RSA-2048", keygen_us: 0, encrypt_or_encap_us: 0, decrypt_or_decap_us: 0, total_us: 0, public_key_bytes: 294, ciphertext_bytes: 256, secret_or_shared_bytes: 32 },
            { algorithm: "ML-KEM-512", keygen_us: 0, encrypt_or_encap_us: 0, decrypt_or_decap_us: 0, total_us: 0, public_key_bytes: 800, ciphertext_bytes: 768, secret_or_shared_bytes: 32 },
            { algorithm: "ML-KEM-768", keygen_us: 0, encrypt_or_encap_us: 0, decrypt_or_decap_us: 0, total_us: 0, public_key_bytes: 1184, ciphertext_bytes: 1088, secret_or_shared_bytes: 32 },
            { algorithm: "ML-KEM-1024", keygen_us: 0, encrypt_or_encap_us: 0, decrypt_or_decap_us: 0, total_us: 0, public_key_bytes: 1568, ciphertext_bytes: 1568, secret_or_shared_bytes: 32 },
        ]
    });
}

async function hybridEncrypt() {
    const plaintext = $("#hybrid-plaintext").value.trim();
    if (!plaintext) {
        setStatus("hybrid-status", "Lütfen şifrelenecek bir metin girin", "error");
        return;
    }

    const btnEnc = $("#btn-hybrid-encrypt");
    const btnDec = $("#btn-hybrid-decrypt");
    btnEnc.disabled = true;
    btnDec.disabled = true;
    setStatus("hybrid-status", "ML-KEM keypair + encapsulate + AES-256-GCM şifreleme…", "loading");

    try {
        const data = await API.hybridEncrypt(plaintext);
        if (data.detail) throw new Error(data.detail);

        state.hybrid.kemCiphertext = data.kem_ciphertext;
        state.hybrid.secretKey = data.secret_key;
        state.hybrid.aesCiphertext = data.aes_ciphertext;
        state.hybrid.nonce = data.nonce;
        state.hybrid.tag = data.tag;

        $("#hybrid-kem-ct").value = data.kem_ciphertext;
        $("#hybrid-aes-ct").value = data.aes_ciphertext;
        $("#hybrid-nonce").value = data.nonce;
        $("#hybrid-tag").value = data.tag;
        $("#hybrid-decrypted").value = "";

        setStatus("hybrid-status", `Hibrit şifreleme tamamlandı — ${data.execution_time_us} µs`, "success");
    } catch (e) {
        setStatus("hybrid-status", `Hata: ${e.message}`, "error");
    } finally {
        btnEnc.disabled = false;
        btnDec.disabled = false;
    }
}

async function hybridDecrypt() {
    const h = state.hybrid;
    if (!h.kemCiphertext || !h.secretKey || !h.aesCiphertext || !h.nonce || !h.tag) {
        setStatus("hybrid-status", "Önce bir metin şifreleyin", "error");
        return;
    }

    const btnEnc = $("#btn-hybrid-encrypt");
    const btnDec = $("#btn-hybrid-decrypt");
    btnEnc.disabled = true;
    btnDec.disabled = true;
    setStatus("hybrid-status", "ML-KEM decapsulate + AES-256-GCM çözme…", "loading");

    try {
        const data = await API.hybridDecrypt({
            kem_ciphertext: h.kemCiphertext,
            secret_key: h.secretKey,
            aes_ciphertext: h.aesCiphertext,
            nonce: h.nonce,
            tag: h.tag,
        });
        if (data.detail) throw new Error(data.detail);

        $("#hybrid-decrypted").value = data.plaintext;

        setStatus("hybrid-status", `Hibrit çözme tamamlandı — ${data.execution_time_us} µs`, "success");
    } catch (e) {
        setStatus("hybrid-status", `Hata: ${e.message}`, "error");
    } finally {
        btnEnc.disabled = false;
        btnDec.disabled = false;
    }
}

document.addEventListener("DOMContentLoaded", () => {
    $("#btn-keypair").addEventListener("click", generateKeypair);
    $("#btn-encap").addEventListener("click", encapsulate);
    $("#btn-decap").addEventListener("click", decapsulate);
    $("#btn-bench").addEventListener("click", runBenchmark);
    $("#btn-hybrid-encrypt").addEventListener("click", hybridEncrypt);
    $("#btn-hybrid-decrypt").addEventListener("click", hybridDecrypt);
    initBenchmarkChart();
});

