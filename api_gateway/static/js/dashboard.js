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
    }).then(r => r.json()),
    dsaKeypair: () => fetch("/api/v1/dsa/keypair", { method: "POST" }).then(r => r.json()),
    dsaSign: (data) => fetch("/api/v1/dsa/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
    }).then(r => r.json()),
    dsaVerify: (data) => fetch("/api/v1/dsa/verify", {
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
    chartLogScale: true,
    lastBenchData: null,
    engineMode: null,
    hybrid: {
        kemCiphertext: null,
        secretKey: null,
        aesCiphertext: null,
        nonce: null,
        tag: null,
    },
    dsa: {
        publicKey: null,
        secretKey: null,
        signature: null,
        message: null,
    }
};

function setStatus(id, text, type) {
    const el = $(`#${id}`);
    if (!el) return;
    el.className = `status-bar ${type}`;
    if (type === "loading") {
        el.innerHTML = `<span class="spinner"></span> ${text}`;
    } else {
        el.textContent = text;
    }
}

function updateEngineBadge(mode) {
    const badge = $("#engine-badge");
    if (!badge) return;
    state.engineMode = mode;
    if (mode === "real") {
        badge.className = "engine-badge real";
        badge.title = I18N.t("engine_real_title");
        badge.textContent = "";
        const dot = document.createElement("span");
        badge.appendChild(dot);
        badge.appendChild(document.createTextNode(I18N.t("engine_real")));
    } else if (mode === "mock") {
        badge.className = "engine-badge mock";
        badge.title = I18N.t("engine_mock_title");
        badge.textContent = "";
        const dot = document.createElement("span");
        badge.appendChild(dot);
        badge.appendChild(document.createTextNode(I18N.t("engine_mock")));
    }
    badge.hidden = false;
}

function refreshEngineBadge() {
    if (state.engineMode !== null) {
        updateEngineBadge(state.engineMode);
    }
}

async function generateKeypair() {
    const btn = $("#btn-keypair");
    btn.disabled = true;
    setStatus("kem-status", I18N.t("kem_gen_loading"), "loading");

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

        setStatus("kem-status", I18N.t("kem_gen_success", { us: I18N.fmt(data.execution_time_us) }), "success");
    } catch (e) {
        setStatus("kem-status", I18N.t("kem_error", { msg: e.message }), "error");
    } finally {
        btn.disabled = false;
    }
}

async function encapsulate() {
    if (!state.publicKey) {
        setStatus("kem-status", I18N.t("kem_gen_no_key"), "error");
        return;
    }

    const btn = $("#btn-encap");
    btn.disabled = true;
    setStatus("kem-status", I18N.t("kem_encap_loading"), "loading");

    try {
        const data = await API.encapsulate(state.publicKey);
        if (data.detail) throw new Error(data.detail);

        state.ciphertext = data.ciphertext;
        state.sharedSecret = data.shared_secret;

        $("#out-ct").value = data.ciphertext;
        $("#out-ss").value = data.shared_secret;

        setStatus("kem-status", I18N.t("kem_encap_success", { us: I18N.fmt(data.execution_time_us) }), "success");
    } catch (e) {
        setStatus("kem-status", I18N.t("kem_error", { msg: e.message }), "error");
    } finally {
        btn.disabled = false;
    }
}

async function decapsulate() {
    if (!state.ciphertext || !state.secretKey) {
        setStatus("kem-status", I18N.t("kem_decap_need"), "error");
        return;
    }

    const btn = $("#btn-decap");
    btn.disabled = true;
    setStatus("kem-status", I18N.t("kem_decap_loading"), "loading");

    try {
        const data = await API.decapsulate(state.ciphertext, state.secretKey);
        if (data.detail) throw new Error(data.detail);

        $("#out-ss").value = data.shared_secret;
        setStatus("kem-status", I18N.t("kem_decap_success", { us: I18N.fmt(data.execution_time_us) }), "success");
    } catch (e) {
        setStatus("kem-status", I18N.t("kem_error", { msg: e.message }), "error");
    } finally {
        btn.disabled = false;
    }
}

async function runBenchmark() {
    const btn = $("#btn-bench");
    const iterations = parseInt($("#bench-iterations").value) || 100;
    btn.disabled = true;
    setStatus("bench-status", I18N.t("bench_loading", { n: I18N.fmt(iterations, { maximumFractionDigits: 0 }) }), "loading");

    try {
        const data = await API.benchmark(iterations);
        if (data.detail) throw new Error(data.detail);

        state.lastBenchData = data;
        if (data.results && data.results[0] && data.results[0].engine_mode) {
            updateEngineBadge(data.results[0].engine_mode);
        } else if (data.engine_mode) {
            updateEngineBadge(data.engine_mode);
        }

        renderChart(data);
        renderStats(data);
        setStatus("bench-status", I18N.t("bench_success", { n: I18N.fmt(data.iterations, { maximumFractionDigits: 0 }) }), "success");
    } catch (e) {
        setStatus("bench-status", I18N.t("bench_error", { msg: e.message }), "error");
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

    const keygenData = algorithms.map(alg => (resultMap[alg] ? (resultMap[alg].keygen_us || 0.001) : 0.001));
    const encapData = algorithms.map(alg => (resultMap[alg] ? (resultMap[alg].encrypt_or_encap_us || 0.001) : 0.001));
    const decapData = algorithms.map(alg => (resultMap[alg] ? (resultMap[alg].decrypt_or_decap_us || 0.001) : 0.001));

    const isLog = state.chartLogScale;
    const yAxisTitle = isLog ? I18N.t("bench_y_axis_log") : I18N.t("bench_y_axis_linear");

    state.chart = new Chart(ctx, {
        type: "bar",
        data: {
            labels: algorithms,
            datasets: [
                {
                    label: I18N.t("bench_chart_keygen"),
                    data: keygenData,
                    backgroundColor: "rgba(88, 105, 221, 0.8)",
                    borderColor: "rgba(88, 105, 221, 1)",
                    borderWidth: 1,
                    borderRadius: 4
                },
                {
                    label: I18N.t("bench_chart_encap"),
                    data: encapData,
                    backgroundColor: "rgba(23, 184, 166, 0.8)",
                    borderColor: "rgba(23, 184, 166, 1)",
                    borderWidth: 1,
                    borderRadius: 4
                },
                {
                    label: I18N.t("bench_chart_decap"),
                    data: decapData,
                    backgroundColor: "rgba(148, 98, 0, 0.7)",
                    borderColor: "rgba(148, 98, 0, 1)",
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
                        color: "#64748B",
                        font: { family: "'Inter', sans-serif", size: 12 },
                        padding: 16,
                        usePointStyle: true,
                        pointStyleWidth: 12
                    }
                },
                tooltip: {
                    backgroundColor: "#FFFFFF",
                    titleColor: "#172033",
                    bodyColor: "#64748B",
                    borderColor: "#E3E8F0",
                    borderWidth: 1,
                    padding: 12,
                    cornerRadius: 8,
                    callbacks: {
                        label: (ctx) => `${ctx.dataset.label}: ${I18N.fmt(ctx.parsed.y)} µs`,
                        afterBody: (items) => {
                            if (!items.length) return "";
                            const alg = algorithms[items[0].dataIndex];
                            const r = resultMap[alg];
                            if (!r) return "";
                            return `\n${I18N.t("bench_tooltip_total")}: ${I18N.fmt(r.total_us)} µs | ${I18N.t("bench_tooltip_pk")}: ${I18N.fmt(r.public_key_bytes, { maximumFractionDigits: 0 })} B | ${I18N.t("bench_tooltip_ct")}: ${I18N.fmt(r.ciphertext_bytes, { maximumFractionDigits: 0 })} B | ${I18N.t("bench_tooltip_ss")}: ${I18N.fmt(r.secret_or_shared_bytes, { maximumFractionDigits: 0 })} B`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    ticks: { color: "#64748B", font: { size: 12 } },
                    grid: { color: "#E3E8F0" }
                },
                y: {
                    type: isLog ? "logarithmic" : "linear",
                    ticks: {
                        color: "#64748B",
                        font: { family: "'JetBrains Mono', monospace", size: 11 },
                        callback: (v) => I18N.fmt(v)
                    },
                    grid: { color: "#E3E8F0" },
                    title: {
                        display: true,
                        text: yAxisTitle,
                        color: "#64748B",
                        font: { size: 12 }
                    }
                }
            },
            animation: {
                duration: 600,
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
                el.textContent = `${I18N.fmt(r.total_us)} µs`;
            }
            const sub = $(`#${mapping.cardId} .stat-sub`);
            if (sub) {
                sub.textContent = `PK: ${I18N.fmt(r.public_key_bytes, { maximumFractionDigits: 0 })} B | CT: ${I18N.fmt(r.ciphertext_bytes, { maximumFractionDigits: 0 })} B | SS: ${I18N.fmt(r.secret_or_shared_bytes, { maximumFractionDigits: 0 })} B`;
            }
        }
    });

    const tbody = $("#benchmark-tbody");
    if (!tbody) return;

    tbody.innerHTML = data.results.map(r => `
        <tr id="row-${r.algorithm.toLowerCase().replace(/[^a-z0-9]/g, '')}">
            <td class="algo-cell"><span class="algo-tag ${r.algorithm.startsWith('ML-KEM') ? 'algo-tag-pqc' : 'algo-tag-classic'}">${r.algorithm}</span></td>
            <td class="num-cell val-total">${I18N.fmt(r.total_us)}</td>
            <td class="num-cell">${I18N.fmt(r.keygen_us)}</td>
            <td class="num-cell">${I18N.fmt(r.encrypt_or_encap_us)}</td>
            <td class="num-cell">${I18N.fmt(r.decrypt_or_decap_us)}</td>
            <td class="num-cell">${I18N.fmt(r.public_key_bytes, { maximumFractionDigits: 0 })}</td>
            <td class="num-cell">${I18N.fmt(r.ciphertext_bytes, { maximumFractionDigits: 0 })}</td>
            <td class="num-cell">${I18N.fmt(r.secret_or_shared_bytes, { maximumFractionDigits: 0 })}</td>
        </tr>
    `).join("");
}

function initBenchmarkChart() {
    renderChart({
        results: [
            { algorithm: "RSA-2048", keygen_us: 0.001, encrypt_or_encap_us: 0.001, decrypt_or_decap_us: 0.001, total_us: 0.001, public_key_bytes: 294, ciphertext_bytes: 256, secret_or_shared_bytes: 32 },
            { algorithm: "ML-KEM-512", keygen_us: 0.001, encrypt_or_encap_us: 0.001, decrypt_or_decap_us: 0.001, total_us: 0.001, public_key_bytes: 800, ciphertext_bytes: 768, secret_or_shared_bytes: 32 },
            { algorithm: "ML-KEM-768", keygen_us: 0.001, encrypt_or_encap_us: 0.001, decrypt_or_decap_us: 0.001, total_us: 0.001, public_key_bytes: 1184, ciphertext_bytes: 1088, secret_or_shared_bytes: 32 },
            { algorithm: "ML-KEM-1024", keygen_us: 0.001, encrypt_or_encap_us: 0.001, decrypt_or_decap_us: 0.001, total_us: 0.001, public_key_bytes: 1568, ciphertext_bytes: 1568, secret_or_shared_bytes: 32 },
        ]
    });
}

async function hybridEncrypt() {
    const plaintext = $("#hybrid-plaintext").value.trim();
    if (!plaintext) {
        setStatus("hybrid-status", I18N.t("hybrid_encrypt_need"), "error");
        return;
    }

    const btnEnc = $("#btn-hybrid-encrypt");
    const btnDec = $("#btn-hybrid-decrypt");
    btnEnc.disabled = true;
    btnDec.disabled = true;
    setStatus("hybrid-status", I18N.t("hybrid_encrypt_loading"), "loading");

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

        setStatus("hybrid-status", I18N.t("hybrid_encrypt_success", { us: I18N.fmt(data.execution_time_us) }), "success");
    } catch (e) {
        setStatus("hybrid-status", I18N.t("hybrid_error", { msg: e.message }), "error");
    } finally {
        btnEnc.disabled = false;
        btnDec.disabled = false;
    }
}

async function hybridDecrypt() {
    const h = state.hybrid;
    if (!h.kemCiphertext || !h.secretKey || !h.aesCiphertext || !h.nonce || !h.tag) {
        setStatus("hybrid-status", I18N.t("hybrid_decrypt_need"), "error");
        return;
    }

    const btnEnc = $("#btn-hybrid-encrypt");
    const btnDec = $("#btn-hybrid-decrypt");
    btnEnc.disabled = true;
    btnDec.disabled = true;
    setStatus("hybrid-status", I18N.t("hybrid_decrypt_loading"), "loading");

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

        setStatus("hybrid-status", I18N.t("hybrid_decrypt_success", { us: I18N.fmt(data.execution_time_us) }), "success");
    } catch (e) {
        setStatus("hybrid-status", I18N.t("hybrid_error", { msg: e.message }), "error");
    } finally {
        btnEnc.disabled = false;
        btnDec.disabled = false;
    }
}

function btoa_utf8(str) {
    return btoa(unescape(encodeURIComponent(str)));
}

async function dsaKeypair() {
    const btn = $("#btn-dsa-keypair");
    btn.disabled = true;
    setStatus("dsa-status", I18N.t("dsa_keypair_loading"), "loading");

    try {
        const data = await API.dsaKeypair();
        if (data.detail) throw new Error(data.detail);

        state.dsa.publicKey = data.public_key_b64;
        state.dsa.secretKey = data.secret_key_b64;

        $("#dsa-pk").value = data.public_key_b64;
        $("#dsa-sk").value = data.secret_key_b64;
        $("#dsa-signature").value = "";
        state.dsa.signature = null;

        setStatus("dsa-status", I18N.t("dsa_keypair_success", { us: I18N.fmt(data.execution_time_us) }), "success");
    } catch (e) {
        setStatus("dsa-status", I18N.t("dsa_error", { msg: e.message }), "error");
    } finally {
        btn.disabled = false;
    }
}

async function dsaSign() {
    const message = $("#dsa-sign-message").value.trim();
    if (!message) {
        setStatus("dsa-status", I18N.t("dsa_sign_need_msg"), "error");
        return;
    }
    if (!state.dsa.secretKey) {
        setStatus("dsa-status", I18N.t("dsa_sign_need_key"), "error");
        return;
    }

    const btn = $("#btn-dsa-sign");
    btn.disabled = true;
    setStatus("dsa-status", I18N.t("dsa_sign_loading"), "loading");

    try {
        const message_b64 = btoa_utf8(message);
        const data = await API.dsaSign({
            algorithm: "ML-DSA-65",
            message_b64: message_b64,
            secret_key_b64: state.dsa.secretKey,
        });
        if (data.detail) throw new Error(data.detail);

        state.dsa.signature = data.signature_b64;
        state.dsa.message = message;
        $("#dsa-signature").value = data.signature_b64;

        $("#dsa-verify-message").value = message;
        $("#dsa-verify-signature").value = data.signature_b64;
        $("#dsa-verify-pk").value = state.dsa.publicKey || "";

        setStatus("dsa-status", I18N.t("dsa_sign_success", { us: I18N.fmt(data.execution_time_us) }), "success");
    } catch (e) {
        setStatus("dsa-status", I18N.t("dsa_error", { msg: e.message }), "error");
    } finally {
        btn.disabled = false;
    }
}

async function dsaVerify() {
    const message = $("#dsa-verify-message").value.trim();
    const signature = $("#dsa-verify-signature").value.trim();
    const publicKey = $("#dsa-verify-pk").value.trim();
    const resultEl = $("#dsa-verify-result");

    if (!message || !signature || !publicKey) {
        setStatus("dsa-status", I18N.t("dsa_verify_need"), "error");
        return;
    }

    const btn = $("#btn-dsa-verify");
    btn.disabled = true;
    setStatus("dsa-status", I18N.t("dsa_verify_loading"), "loading");

    try {
        const message_b64 = btoa_utf8(message);
        const data = await API.dsaVerify({
            algorithm: "ML-DSA-65",
            message_b64: message_b64,
            signature_b64: signature,
            public_key_b64: publicKey,
        });
        if (data.detail) throw new Error(data.detail);

        if (data.valid) {
            resultEl.className = "dsa-verify-result dsa-valid";
            resultEl.innerHTML = `<svg class="dsa-result-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg> ${I18N.t("dsa_sig_valid")}`;
        } else {
            resultEl.className = "dsa-verify-result dsa-invalid";
            resultEl.innerHTML = `<svg class="dsa-result-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg> ${I18N.t("dsa_sig_invalid")}`;
        }

        const resultWord = data.valid ? I18N.t("dsa_verify_valid") : I18N.t("dsa_verify_invalid");
        setStatus("dsa-status", I18N.t("dsa_verify_success", { us: I18N.fmt(data.execution_time_us), result: resultWord }), "success");
    } catch (e) {
        resultEl.className = "dsa-verify-result dsa-invalid";
        resultEl.innerHTML = `<svg class="dsa-result-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> ${I18N.t("dsa_error", { msg: e.message })}`;
        setStatus("dsa-status", I18N.t("dsa_error", { msg: e.message }), "error");
    } finally {
        btn.disabled = false;
    }
}

function initTabs() {
    const tabBtns = $$(".tab-btn");
    const tabPanes = $$(".tab-pane");

    tabBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            const targetId = btn.getAttribute("data-tab");
            tabBtns.forEach(b => b.classList.remove("active"));
            tabPanes.forEach(p => p.classList.remove("active"));

            btn.classList.add("active");
            const targetPane = $(`#${targetId}`);
            if (targetPane) {
                targetPane.classList.add("active");
            }

            if (targetId === "card-benchmark" && state.chart) {
                setTimeout(() => { state.chart.resize(); }, 50);
            }
        });
    });
}

function initLangSwitch() {
    const btn = $("#lang-btn");
    const menu = $("#lang-menu");
    const trBtn = $("#lang-tr");
    const enBtn = $("#lang-en");
    if (!btn || !menu || !trBtn || !enBtn) return;

    const items = [trBtn, enBtn];

    function openMenu() {
        menu.removeAttribute("hidden");
        btn.setAttribute("aria-expanded", "true");
        const activeItem = items.find(el => el.classList.contains("active")) || items[0];
        activeItem.focus();
    }

    function closeMenu(focusBtn = false) {
        if (!menu.hasAttribute("hidden")) {
            menu.setAttribute("hidden", "");
            btn.setAttribute("aria-expanded", "false");
            if (focusBtn) btn.focus();
        }
    }

    btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (menu.hasAttribute("hidden")) {
            openMenu();
        } else {
            closeMenu();
        }
    });

    btn.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openMenu();
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            openMenu();
            items[items.length - 1].focus();
        }
    });

    items.forEach((item, index) => {
        item.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                closeMenu(true);
            } else if (e.key === "ArrowDown") {
                e.preventDefault();
                items[(index + 1) % items.length].focus();
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                items[(index - 1 + items.length) % items.length].focus();
            } else if (e.key === "Tab") {
                closeMenu();
            }
        });
    });

    document.addEventListener("click", (e) => {
        if (!btn.contains(e.target) && !menu.contains(e.target)) {
            closeMenu();
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !menu.hasAttribute("hidden")) {
            closeMenu(true);
        }
    });

    function selectLanguage(lang) {
        I18N.setLang(lang, () => {
            if (state.lastBenchData) {
                renderChart(state.lastBenchData);
                renderStats(state.lastBenchData);
            } else {
                initBenchmarkChart();
            }
            refreshEngineBadge();
        });
        closeMenu(true);
    }

    trBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        selectLanguage("tr");
    });

    enBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        selectLanguage("en");
    });

    const currentLang = I18N.getLang();
    trBtn.classList.toggle("active", currentLang === "tr");
    trBtn.setAttribute("aria-checked", String(currentLang === "tr"));
    enBtn.classList.toggle("active", currentLang === "en");
    enBtn.setAttribute("aria-checked", String(currentLang === "en"));
}

function initScaleToggle() {
    const logBtn = $("#btn-scale-log");
    const linearBtn = $("#btn-scale-linear");
    if (!logBtn || !linearBtn) return;

    logBtn.addEventListener("click", () => {
        state.chartLogScale = true;
        logBtn.classList.add("active");
        linearBtn.classList.remove("active");
        const data = state.lastBenchData || {
            results: [
                { algorithm: "RSA-2048", keygen_us: 0.001, encrypt_or_encap_us: 0.001, decrypt_or_decap_us: 0.001, total_us: 0.001, public_key_bytes: 294, ciphertext_bytes: 256, secret_or_shared_bytes: 32 },
                { algorithm: "ML-KEM-512", keygen_us: 0.001, encrypt_or_encap_us: 0.001, decrypt_or_decap_us: 0.001, total_us: 0.001, public_key_bytes: 800, ciphertext_bytes: 768, secret_or_shared_bytes: 32 },
                { algorithm: "ML-KEM-768", keygen_us: 0.001, encrypt_or_encap_us: 0.001, decrypt_or_decap_us: 0.001, total_us: 0.001, public_key_bytes: 1184, ciphertext_bytes: 1088, secret_or_shared_bytes: 32 },
                { algorithm: "ML-KEM-1024", keygen_us: 0.001, encrypt_or_encap_us: 0.001, decrypt_or_decap_us: 0.001, total_us: 0.001, public_key_bytes: 1568, ciphertext_bytes: 1568, secret_or_shared_bytes: 32 },
            ]
        };
        renderChart(data);
    });

    linearBtn.addEventListener("click", () => {
        state.chartLogScale = false;
        linearBtn.classList.add("active");
        logBtn.classList.remove("active");
        const data = state.lastBenchData || {
            results: [
                { algorithm: "RSA-2048", keygen_us: 0.001, encrypt_or_encap_us: 0.001, decrypt_or_decap_us: 0.001, total_us: 0.001, public_key_bytes: 294, ciphertext_bytes: 256, secret_or_shared_bytes: 32 },
                { algorithm: "ML-KEM-512", keygen_us: 0.001, encrypt_or_encap_us: 0.001, decrypt_or_decap_us: 0.001, total_us: 0.001, public_key_bytes: 800, ciphertext_bytes: 768, secret_or_shared_bytes: 32 },
                { algorithm: "ML-KEM-768", keygen_us: 0.001, encrypt_or_encap_us: 0.001, decrypt_or_decap_us: 0.001, total_us: 0.001, public_key_bytes: 1184, ciphertext_bytes: 1088, secret_or_shared_bytes: 32 },
                { algorithm: "ML-KEM-1024", keygen_us: 0.001, encrypt_or_encap_us: 0.001, decrypt_or_decap_us: 0.001, total_us: 0.001, public_key_bytes: 1568, ciphertext_bytes: 1568, secret_or_shared_bytes: 32 },
            ]
        };
        renderChart(data);
    });
}

document.addEventListener("DOMContentLoaded", () => {
    I18N.applyAll();
    initLangSwitch();

    $("#btn-keypair").addEventListener("click", generateKeypair);
    $("#btn-encap").addEventListener("click", encapsulate);
    $("#btn-decap").addEventListener("click", decapsulate);
    $("#btn-bench").addEventListener("click", runBenchmark);
    $("#btn-hybrid-encrypt").addEventListener("click", hybridEncrypt);
    $("#btn-hybrid-decrypt").addEventListener("click", hybridDecrypt);
    $("#btn-dsa-keypair").addEventListener("click", dsaKeypair);
    $("#btn-dsa-sign").addEventListener("click", dsaSign);
    $("#btn-dsa-verify").addEventListener("click", dsaVerify);
    initTabs();
    initScaleToggle();
    initBenchmarkChart();
});
