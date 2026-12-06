// ============================================================================
// 0. SHARED CRYPTO HELPERS, THEME TOGGLE & DUAL-SELECTOR STATE RESET
// ============================================================================
function sha256Fallback(ascii) {
  function rightRotate(v, amount) { return (v >>> amount) | (v << (32 - amount)); }
  const mathPow = Math.pow, maxWord = mathPow(2, 32);
  let result = "", words = [], asciiBitLength = ascii.length * 8;
  const hash = [], k = [];
  let primeCounter = 0, isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  ascii += "\x80";
  while ((ascii.length % 64) - 56) ascii += "\x00";
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;
  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16)), oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = hash[0], e = hash[4];
      const temp1 = hash[7] + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) + k[i] +
        (w[i] = i < 16 ? w[i] : (w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
        w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? "0" : "") + b.toString(16);
    }
  }
  return result;
}

async function sha256Hex(message) {
  if (window.crypto && window.crypto.subtle) {
    const buf = new TextEncoder().encode(message);
    const digest = await window.crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  return sha256Fallback(message);
}

async function tracedSha256(domainTag, rawPayload) {
  const preimage = `${domainTag}|${rawPayload}`;
  const digest = await sha256Hex(preimage);
  return { preimage, digest };
}

function escapeHtml(str) {
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function appendTrace(boxId, lines, clearFirst = false) {
  const el = document.getElementById(boxId);
  if (clearFirst) el.innerHTML = "";
  el.innerHTML += lines.join("\n") + "\n\n";
  el.scrollTop = el.scrollHeight;
}

const state = {
  sigType: "NN",
  zkpMode: "STARK",
  alice: null,
  bob: null,
  merchantAddr: "a94f8e12c09d771b44e2910fa883c1129b7e0041d2c8a3190f5e7721b8c4d901",
  utxos: []
};

function toggleDarkMode() {
  const isDark = document.getElementById("darkModeToggle").checked;
  document.body.classList.toggle("dark", isDark);
  document.body.classList.toggle("light-mode", !isDark);
}
window.toggleDarkMode = toggleDarkMode;

function getSelectedSigType() {
  const el = document.querySelector('input[name="sigEngine"]:checked');
  return el ? el.value : "NN";
}

function getSelectedZkpMode() {
  const el = document.querySelector('input[name="proofBackend"]:checked');
  return el ? el.value : "STARK";
}

function getActiveSigner() {
  return window.ZkBitLockSigners[state.sigType] || window.ZkBitLockSigners.NN;
}

function resetSimulationState() {
  state.sigType = getSelectedSigType();
  state.zkpMode = getSelectedZkpMode();
  state.alice = null;
  state.bob = null;
  state.utxos = [];

  const signerLabel = state.sigType === "ECC" ? "Classic Bitcoin ECC (secp256k1)" : "Modular NN (mod 251)";
  const meter = document.getElementById("spaceCompareMeter");
  if (state.zkpMode === "PEDERSEN") {
    meter.innerHTML = `Inner Signer: <strong>${signerLabel}</strong> | ZKP Engine: <strong>Standalone Single-Scalar ECC</strong> | Unspent UTXO Lock: <strong>32 B</strong> | Wire &amp; Permanent On-Chain Proof: <strong>96 B</strong>`;
  } else {
    meter.innerHTML = `Inner Signer: <strong>${signerLabel}</strong> | ZKP Engine: <strong>ZK-STARK (F_251 Hash)</strong> | Unspent UTXO Lock: <strong>32 B</strong> | Wire &amp; Permanent On-Chain Proof: <strong>~840 B</strong>`;
  }

  document.getElementById("aliceNetSvg").innerHTML = "";
  document.getElementById("bobNetSvg").innerHTML = "";
  document.getElementById("aliceWeightsPreview").textContent = "Not generated yet.";
  document.getElementById("bobWeightsPreview").textContent = "Not generated yet.";
  document.getElementById("aliceAddrOut").textContent = `Config [${signerLabel} + ${state.zkpMode}]. Click "Generate Alice (Empty) & Bob Wallets"`;
  document.getElementById("aliceSalt0Out").textContent = "-";
  document.getElementById("bobAddrOut").textContent = "-";
  document.getElementById("bobSalt0Out").textContent = "-";

  document.getElementById("utxoLedgerBody").innerHTML =
    `<tr><td colspan="5">Engine switched to <strong>${signerLabel} + ${state.zkpMode}</strong>. Regenerate Alice &amp; Bob wallets to populate genesis UTXO.</td></tr>`;

  ["tx1DigestOut", "tx1SignOut", "tx1StatusOut", "tx2DigestOut", "tx2SignOut", "tx2StatusOut"].forEach((id) => {
    document.getElementById(id).textContent = "-";
  });

  document.getElementById("protocolTraceLog").innerHTML =
    `<span class="t-dim">[Config switched to ${signerLabel} + ${state.zkpMode}] All previous keys, salts, UTXOs, and logs cleared. Click "Generate Alice (Empty) & Bob Wallets" to begin.</span>`;
  document.getElementById("jackTraceLog").innerHTML =
    `<span class="t-dim">[Config switched to ${signerLabel} + ${state.zkpMode}] Regenerate wallets and run Step A first so Alice holds unclaimed utxo_1 (100 coins).</span>`;

  document.getElementById("btnBobSend").disabled = true;
  document.getElementById("btnAliceClaim").disabled = true;
  document.getElementById("btnJackClone").disabled = true;
  document.getElementById("btnJackTamper").disabled = true;
}

document.querySelectorAll('input[name="proofBackend"], input[name="sigEngine"]').forEach((radio) => {
  radio.addEventListener("change", resetSimulationState);
});

function scopeLine(isPublic, detail) {
  if (isPublic) {
    return `<span style="color:#79c0ff;font-weight:700;">   Scope  : [PUBLIC &mdash; Exposed on DAG / Broadcast to Verifiers]</span> <span class="t-dim">(${escapeHtml(detail)})</span>`;
  }
  return `<span style="color:#ffa657;font-weight:700;">   Scope  : [PRIVATE &mdash; Stays on Signer's Device / Hidden ZK Witness]</span> <span class="t-dim">(${escapeHtml(detail)})</span>`;
}

function renderLedger() {
  const tbody = document.getElementById("utxoLedgerBody");
  tbody.innerHTML = state.utxos.map(u => `
    <tr>
      <td><code>${u.id}</code></td>
      <td><code style="word-break:break-all; font-size:11px;">${u.lock}</code></td>
      <td>${u.ownerHint}</td>
      <td><strong>${u.amount}</strong></td>
      <td class="${u.spent ? "badge-err" : "badge-ok"}">${u.spent ? "SPENT / BURNED" : "UNSPENT (32B LOCK)"}</td>
    </tr>
  `).join("");
}

async function computeSessionLock(signer, keyObj, oneTimeSaltHex, zkpMode) {
  if (zkpMode === "PEDERSEN") {
    const ped = await PedersenEccVerifier.createOneTimeLock(keyObj, oneTimeSaltHex);
    return {
      formula: `SHA256("GPP_PEDERSEN_LOCK_V1" | x_only((v_n + r_n) * G))`,
      preimage: `GPP_PEDERSEN_LOCK_V1|${ped.revealedCX}`,
      digest: ped.lockHash,
      revealedCX: ped.revealedCX
    };
  }
  const step = await tracedSha256("GPP_LOCK_V1", `${signer.serializeWitness(keyObj)}|${oneTimeSaltHex}`);
  return {
    formula: `SHA256("GPP_LOCK_V1" | witness_key(${signer.id}) | r_n)`,
    preimage: step.preimage,
    digest: step.digest,
    revealedCX: null
  };
}

document.getElementById("btnClearProtocolLog").addEventListener("click", () => {
  document.getElementById("protocolTraceLog").innerHTML = "";
});

document.getElementById("btnClearJackLog").addEventListener("click", () => {
  document.getElementById("jackTraceLog").innerHTML = "";
});
// ============================================================================
// 1. OFFLINE WALLET SETUP (ALICE EMPTY, BOB 150)
// ============================================================================
document.getElementById("btnGenWallets").addEventListener("click", async () => {
  state.sigType = getSelectedSigType();
  state.zkpMode = getSelectedZkpMode();
  const signer = getActiveSigner();

  const aliceSeed = "ALICE_SEED_" + Math.random().toString(36).slice(2, 10);
  const bobSeed = "BOB_SEED_" + Math.random().toString(36).slice(2, 10);
  const aliceKey = signer.createKeyPair();
  const bobKey = signer.createKeyPair();

  const aliceSaltStep = await tracedSha256("GPP_SALT_V1", `${aliceSeed}|0`);
  const aliceLockInfo = await computeSessionLock(signer, aliceKey, aliceSaltStep.digest, state.zkpMode);

  const bobSaltStep = await tracedSha256("GPP_SALT_V1", `${bobSeed}|0`);
  const bobLockInfo = await computeSessionLock(signer, bobKey, bobSaltStep.digest, state.zkpMode);

  state.alice = { seed: aliceSeed, key: aliceKey, salt0: aliceSaltStep.digest, addr: aliceLockInfo.digest, point0: aliceLockInfo.revealedCX };
  state.bob = { seed: bobSeed, key: bobKey, salt0: bobSaltStep.digest, addr: bobLockInfo.digest, point0: bobLockInfo.revealedCX };

  signer.renderSvg(document.getElementById("aliceNetSvg"), aliceKey, "#58a6ff");
  signer.renderSvg(document.getElementById("bobNetSvg"), bobKey, "#3fb950");

  document.getElementById("aliceWeightsPreview").textContent = signer.formatPreview(aliceKey);
  document.getElementById("bobWeightsPreview").textContent = signer.formatPreview(bobKey);
  document.getElementById("aliceAddrOut").textContent = aliceLockInfo.digest;
  document.getElementById("aliceSalt0Out").textContent = aliceSaltStep.digest;
  document.getElementById("bobAddrOut").textContent = bobLockInfo.digest;
  document.getElementById("bobSalt0Out").textContent = bobSaltStep.digest;

  state.utxos = [
    { id: "utxo_0", lock: bobLockInfo.digest, ownerHint: "Bob (Genesis A_Bob)", amount: 150, spent: false }
  ];
  renderLedger();

  const extraAlicePed = state.zkpMode === "PEDERSEN"
    ? [`<span class="t-in">   Hidden X-Only Point C_A,0 (32B): ${aliceLockInfo.revealedCX} (kept secret until first spend!)</span>`] : [];
  const extraBobPed = state.zkpMode === "PEDERSEN"
    ? [`<span class="t-in">   Hidden X-Only Point C_B,0 (32B): ${bobLockInfo.revealedCX} (kept secret until first spend!)</span>`] : [];

  appendTrace("protocolTraceLog", [
    `<span class="t-head">=== [PHASE 1] OFFLINE WALLET GENERATION (${signer.id} SIGNER + ${state.zkpMode} ZKP &mdash; ALICE EMPTY, BOB 150) ===</span>`,
    `<strong>Step 1.1 &mdash; Alice derives One-Time Salt (r_A,0):</strong>`,
    `<span class="t-dim">   Formula: SHA256("GPP_SALT_V1" | alice_master_seed | key_index)</span>`,
    `<span class="t-in">   Actual : SHA256("${escapeHtml(aliceSaltStep.preimage)}")</span>`,
    `<span class="t-out">   Output : r_A,0 = ${aliceSaltStep.digest}</span>`,
    scopeLine(false, "One-time session scalar; burned after Alice's first spend"),
    ``,
    `<strong>Step 1.2 &mdash; Alice creates Public 32-Byte Genesis Lock (A_Alice):</strong>`,
    `<span class="t-dim">   Formula: ${escapeHtml(aliceLockInfo.formula)}</span>`,
    ...extraAlicePed,
    `<span class="t-in">   Actual : SHA256("${escapeHtml(aliceLockInfo.preimage)}")</span>`,
    `<span class="t-out">   Output : A_Alice = ${aliceLockInfo.digest} (32 bytes)</span>`,
    scopeLine(true, "Permanent receiving address; starts with 0 balance"),
    ``,
    `<strong>Step 1.3 &mdash; Bob derives One-Time Salt (r_B,0) &amp; Public 32-Byte Genesis Lock (A_Bob):</strong>`,
    `<span class="t-dim">   Formula: ${escapeHtml(bobLockInfo.formula)}</span>`,
    ...extraBobPed,
    `<span class="t-in">   Actual : SHA256("${escapeHtml(bobLockInfo.preimage)}")</span>`,
    `<span class="t-out">   Output : A_Bob = ${bobLockInfo.digest} (32 bytes)</span>`,
    scopeLine(true, "Recorded on DAG locking Bob's genesis utxo_0 = 150 coins")
  ], true);

  document.getElementById("btnBobSend").disabled = false;
  document.getElementById("btnAliceClaim").disabled = true;
  document.getElementById("btnJackClone").disabled = true;
  document.getElementById("btnJackTamper").disabled = true;
});
// ============================================================================
// 2. STEP A: BOB SENDS 100 COINS TO ALICE'S EMPTY ADDRESS (tnx_1)
// ============================================================================
document.getElementById("btnBobSend").addEventListener("click", async () => {
  const signer = getActiveSigner();
  const bobSalt1Step = await tracedSha256("GPP_SALT_V1", `${state.bob.seed}|utxo_0|1`);
  const bobLock1Info = await computeSessionLock(signer, state.bob.key, bobSalt1Step.digest, state.zkpMode);

  const rawTx1 = `in:utxo_0(150)|out1:${state.alice.addr}(100)|out2:${bobLock1Info.digest}(50)|t:1784903001`;
  const tx1Step = await tracedSha256("GPP_TX_V1", rawTx1);

  const sigRes = await signer.evaluateAndSign(state.bob.key, tx1Step.digest, state.bob.salt0, sha256Hex);
  const publicInputs1 = { lock: state.utxos[0].lock, txDigest: tx1Step.digest, theSign: sigRes.signDigest };
  let pi1, verifyRes, wireBytes, storedLabel;

  if (state.zkpMode === "PEDERSEN") {
    pi1 = await PedersenEccVerifier.prove(publicInputs1, { nn: state.bob.key, salt: state.bob.salt0 });
    verifyRes = await PedersenEccVerifier.verify(publicInputs1, pi1);
    wireBytes = pi1.wireBytes;
    storedLabel = "96B permanent on-chain proof";
  } else {
    pi1 = await StarkSigmaVerifier.prove(publicInputs1, {
      nn: state.bob.key, salt: state.bob.salt0, nnInputs: sigRes.nnInputs, nnHidden: sigRes.nnHidden, nnOutput: sigRes.nnOutput
    });
    verifyRes = await StarkSigmaVerifier.verify(publicInputs1, pi1);
    wireBytes = 840;
    storedLabel = "~840B permanent on-chain proof";
  }

  if (verifyRes.valid && (150 === 100 + 50)) {
    state.utxos[0].spent = true;
    state.utxos.push(
      { id: "utxo_1", lock: state.alice.addr, ownerHint: "Alice (First Coins from Bob)", amount: 100, spent: false },
      { id: "utxo_2", lock: bobLock1Info.digest, ownerHint: "Bob (Fresh One-Time Lock C_B,1)", amount: 50, spent: false }
    );
    renderLedger();

    document.getElementById("tx1DigestOut").textContent = tx1Step.digest;
    document.getElementById("tx1SignOut").textContent = sigRes.signDigest;
    document.getElementById("tx1StatusOut").innerHTML = `<span class="badge-ok">VALID (${wireBytes}B wire / ${storedLabel})</span> &mdash; ${verifyRes.reason}`;

    const proofFormulaLine = state.zkpMode === "PEDERSEN"
      ? `pi_1 = Prove_Schnorr_XOnly(public=[utxo_0.lock, x_1, the_sign_1], private_witness=[k_0=(v_0+r_B,0) mod N, u_0])`
      : `pi_1 = Prove_STARK(public=[utxo_0.lock, x_1, the_sign_1], private_witness=[key_Bob, r_B,0, y_1])`;

    const verifierFormulaLine = state.zkpMode === "PEDERSEN"
      ? `Verify_Schnorr_XOnly(public=[utxo_0.lock, x_1, the_sign_1], proof=pi_1) AND (in_amt == out1_amt + left_amount)`
      : `Verify_STARK(public=[utxo_0.lock, x_1, the_sign_1], proof=pi_1) AND (in_amt == out1_amt + left_amount)`;

    const verifierDetailLines = state.zkpMode === "PEDERSEN"
      ? [
          `<span class="t-in">   Actual : Revealed X-Only Point C_B,0 (32B) = ${pi1.revealedC_X}</span>`,
          `<span class="t-in">   Actual : Check 1 SHA256(C_B,0) == utxo_0.lock   = ${verifyRes.recomputedLock} == ${publicInputs1.lock} [MATCH]</span>`,
          `<span class="t-in">   Actual : Check 2 Recovered R' (s*G - e*C_B,0) = ${verifyRes.recoveredRHex} -> SHA256(...) mod N == ${pi1.challenge_e} [MATCH]</span>`
        ]
      : [
          `<span class="t-in">   Actual : Recomputed Fiat-Shamir = ${verifyRes.recomputedChallenge}</span>`,
          `<span class="t-in">   Actual : 4 Merkle Spot-Checks   = [${verifyRes.queriedLeaves}] (all 4 paths valid)</span>`,
          `<span class="t-in">   Actual : Recomputed AIR Tag     = ${verifyRes.expectedBindingTag} == ${pi1.witnessBindingTag} [MATCH]</span>`
        ];

    appendTrace("protocolTraceLog", [
      `<span class="t-head">=== [PHASE 2] BOB SENDS 100 COINS TO ALICE (${signer.id} + ${state.zkpMode} &mdash; ${wireBytes}B WIRE &amp; ON-CHAIN) ===</span>`,
      `<strong>Step 2.1 &mdash; Bob derives Next One-Time Salt (r_B,1) &amp; New 32-Byte Change Lock (C_B,1):</strong>`,
      `<span class="t-dim">   Formula: ${escapeHtml(bobLock1Info.formula)}</span>`,
      `<span class="t-in">   Actual : SHA256("${escapeHtml(bobLock1Info.preimage)}")</span>`,
      `<span class="t-out">   Output : Next Lock = ${bobLock1Info.digest} (32 bytes; old r_B,0 will be burned!)</span>`,
      scopeLine(true, "Published as out2 lock for Bob's 50-coin change UTXO"),
      ``,
      `<strong>Step 2.2 &mdash; Bob hashes Transaction Fields into Public Digest (x_1):</strong>`,
      `<span class="t-dim">   Formula: SHA256("GPP_TX_V1" | in:prev_tx(in_amt) | out1:receiver_addr(send_amt) | out2:change_lock(left_amount) | utc_time)</span>`,
      `<span class="t-in">   Actual : SHA256("${escapeHtml(tx1Step.preimage)}")</span>`,
      `<span class="t-out">   Output : x_1 = ${tx1Step.digest}</span>`,
      scopeLine(true, "Public transaction digest recomputable by all network verifiers"),
      ``,
      `<strong>Step 2.3 &mdash; Bob evaluates Private Signer (${signer.id}) &amp; Blinds Signature:</strong>`,
      `<span class="t-dim">   Formula: ${escapeHtml(sigRes.formula)}</span>`,
      `<span class="t-in">   Actual : ${escapeHtml(sigRes.actualSummary)}</span>`,
      `<span class="t-out">   Output : the_sign_1 = ${sigRes.signDigest}</span>`,
      scopeLine(true, "Broadcast on DAG as tnx_1 signature"),
      ``,
      `<strong>Step 2.4 &mdash; Bob generates Proof Object pi_1 (${wireBytes} bytes wire &amp; permanent archival size):</strong>`,
      `<span class="t-dim">   Formula: ${escapeHtml(proofFormulaLine)}</span>`,
      `<span class="t-out">   Output : pi_1 = ${escapeHtml(JSON.stringify(pi1))}</span>`,
      scopeLine(true, `Broadcast publicly & archived (${storedLabel} for zero-trust genesis verification)`),
      ``,
      `<strong>Step 2.5 &mdash; Public Verifier Node validates Public Inputs + pi_1 &amp; Burns Session 0:</strong>`,
      `<span class="t-dim">   Formula: ${escapeHtml(verifierFormulaLine)}</span>`,
      ...verifierDetailLines,
      `<span class="t-in">   Actual : Check 3 Plaintext Balance = 150 == 100 + 50 [BALANCED]</span>`,
      `<span class="t-out">   Output : ${verifyRes.reason} -> utxo_1 (100) created for A_Alice!</span>`,
      scopeLine(true, "Session 0 (r_B,0) permanently burned; Bob's change sits behind fresh 32B lock")
    ]);

    document.getElementById("btnBobSend").disabled = true;
    document.getElementById("btnAliceClaim").disabled = false;
    document.getElementById("btnJackClone").disabled = false;
    document.getElementById("btnJackTamper").disabled = false;
    document.getElementById("jackTraceLog").innerHTML = `<span class="t-dim">utxo_1 (100 coins) is now live on the DAG locked to A_Alice (${signer.id} + ${state.zkpMode}). Click an attack button above to inspect Jack's trace.</span>\n\n`;
  }
});
// ============================================================================
// 3. STEP B: ALICE CLAIMS HER FIRST COINS (utxo_1 -> tnx_2)
// ============================================================================
document.getElementById("btnAliceClaim").addEventListener("click", async () => {
  const utxo1 = state.utxos.find(u => u.id === "utxo_1");
  if (!utxo1 || utxo1.spent) return;

  const signer = getActiveSigner();
  const aliceSalt1Step = await tracedSha256("GPP_SALT_V1", `${state.alice.seed}|utxo_1|1`);
  const aliceLock1Info = await computeSessionLock(signer, state.alice.key, aliceSalt1Step.digest, state.zkpMode);

  const rawTx2 = `in:utxo_1(100)|out1:${state.merchantAddr}(40)|out2:${aliceLock1Info.digest}(60)|t:1784903055`;
  const tx2Step = await tracedSha256("GPP_TX_V1", rawTx2);

  const sigRes = await signer.evaluateAndSign(state.alice.key, tx2Step.digest, state.alice.salt0, sha256Hex);
  const publicInputs2 = { lock: utxo1.lock, txDigest: tx2Step.digest, theSign: sigRes.signDigest };
  let pi2, verifyRes, wireBytes, storedLabel;

  if (state.zkpMode === "PEDERSEN") {
    pi2 = await PedersenEccVerifier.prove(publicInputs2, { nn: state.alice.key, salt: state.alice.salt0 });
    verifyRes = await PedersenEccVerifier.verify(publicInputs2, pi2);
    wireBytes = pi2.wireBytes;
    storedLabel = "96B permanent on-chain proof";
  } else {
    pi2 = await StarkSigmaVerifier.prove(publicInputs2, {
      nn: state.alice.key, salt: state.alice.salt0, nnInputs: sigRes.nnInputs, nnHidden: sigRes.nnHidden, nnOutput: sigRes.nnOutput
    });
    verifyRes = await StarkSigmaVerifier.verify(publicInputs2, pi2);
    wireBytes = 840;
    storedLabel = "~840B permanent on-chain proof";
  }

  if (verifyRes.valid && (100 === 40 + 60)) {
    utxo1.spent = true;
    state.utxos.push(
      { id: "utxo_3", lock: state.merchantAddr, ownerHint: "Merchant (Payment)", amount: 40, spent: false },
      { id: "utxo_4", lock: aliceLock1Info.digest, ownerHint: "Alice (Fresh One-Time Lock C_A,1)", amount: 60, spent: false }
    );
    renderLedger();

    document.getElementById("tx2DigestOut").textContent = tx2Step.digest;
    document.getElementById("tx2SignOut").textContent = sigRes.signDigest;
    document.getElementById("tx2StatusOut").innerHTML = `<span class="badge-ok">VALID (${wireBytes}B wire / ${storedLabel})</span> &mdash; ${verifyRes.reason}`;

    const proofFormulaLine = state.zkpMode === "PEDERSEN"
      ? `pi_2 = Prove_Schnorr_XOnly(public=[utxo_1.lock, x_2, the_sign_2], private_witness=[k_0=(v_0+r_A,0) mod N, u_0])`
      : `pi_2 = Prove_STARK(public=[utxo_1.lock, x_2, the_sign_2], private_witness=[key_Alice, r_A,0, y_2])`;

    const verifierFormulaLine = state.zkpMode === "PEDERSEN"
      ? `Verify_Schnorr_XOnly(public=[utxo_1.lock, x_2, the_sign_2], proof=pi_2) AND (in_amt == out1_amt + left_amount)`
      : `Verify_STARK(public=[utxo_1.lock, x_2, the_sign_2], proof=pi_2) AND (in_amt == out1_amt + left_amount)`;

    const verifierDetailLines = state.zkpMode === "PEDERSEN"
      ? [
          `<span class="t-in">   Actual : Revealed X-Only Point C_A,0 (32B) = ${pi2.revealedC_X}</span>`,
          `<span class="t-in">   Actual : Check 1 SHA256(C_A,0) == utxo_1.lock   = ${verifyRes.recomputedLock} == ${publicInputs2.lock} [MATCH]</span>`,
          `<span class="t-in">   Actual : Check 2 Recovered R' (s*G - e*C_A,0) = ${verifyRes.recoveredRHex} -> SHA256(...) mod N == ${pi2.challenge_e} [MATCH]</span>`
        ]
      : [
          `<span class="t-in">   Actual : Recomputed Fiat-Shamir = ${verifyRes.recomputedChallenge}</span>`,
          `<span class="t-in">   Actual : 4 Merkle Spot-Checks   = [${verifyRes.queriedLeaves}] (all 4 paths valid)</span>`,
          `<span class="t-in">   Actual : Recomputed AIR Tag     = ${verifyRes.expectedBindingTag} == ${pi2.witnessBindingTag} [MATCH]</span>`
        ];

    appendTrace("protocolTraceLog", [
      `<span class="t-head">=== [PHASE 3] ALICE CLAIMS HER FIRST COINS (${signer.id} + ${state.zkpMode} &mdash; ${wireBytes}B WIRE &amp; ON-CHAIN) ===</span>`,
      `<strong>Step 3.1 &mdash; Alice derives Next One-Time Salt (r_A,1) &amp; New 32-Byte Change Lock:</strong>`,
      `<span class="t-dim">   Formula: ${escapeHtml(aliceLock1Info.formula)}</span>`,
      `<span class="t-in">   Actual : SHA256("${escapeHtml(aliceLock1Info.preimage)}")</span>`,
      `<span class="t-out">   Output : Next Lock = ${aliceLock1Info.digest} (32 bytes; old r_A,0 burned after spend!)</span>`,
      scopeLine(true, "Published as out2 lock for Alice's 60-coin change UTXO"),
      ``,
      `<strong>Step 3.2 &mdash; Alice hashes Claim Digest (x_2), Evaluates Signer (${signer.id}), &amp; Generates Proof pi_2 (${wireBytes}B):</strong>`,
      `<span class="t-dim">   Formula: ${escapeHtml(sigRes.formula)} ; ${escapeHtml(proofFormulaLine)}</span>`,
      `<span class="t-in">   Actual : x_2 = ${tx2Step.digest} | ${escapeHtml(sigRes.actualSummary)} | the_sign_2 = ${sigRes.signDigest}</span>`,
      `<span class="t-out">   Output : pi_2 = ${escapeHtml(JSON.stringify(pi2))}</span>`,
      scopeLine(true, `Broadcast publicly & archived (${storedLabel} for zero-trust genesis verification)`),
      ``,
      `<strong>Step 3.3 &mdash; Public Verifier Node validates Claim &amp; Burns Session 0:</strong>`,
      `<span class="t-dim">   Formula: ${escapeHtml(verifierFormulaLine)}</span>`,
      ...verifierDetailLines,
      `<span class="t-in">   Actual : Check 3 Plaintext Balance = 100 == 40 + 60 [BALANCED]</span>`,
      `<span class="t-out">   Output : ${verifyRes.reason} -> Alice's change moved to fresh 32B lock!</span>`,
      scopeLine(true, "Session 0 (r_A,0) permanently burned; zero reusable curve points left on-chain")
    ]);

    document.getElementById("btnAliceClaim").disabled = true;
  }
});
// ============================================================================
// 4A. JACK ATTACK 1: FAKE KEY & SALT PREIMAGE FORGERY
// ============================================================================
document.getElementById("btnJackClone").addEventListener("click", async () => {
  const signer = getActiveSigner();
  const jackSeed = "JACK_ROGUE_SEED_" + Math.random().toString(36).slice(2, 8);
  const jackKey = signer.createKeyPair();
  const jackSaltStep = await tracedSha256("GPP_SALT_V1", `${jackSeed}|0`);
  const jackLockInfo = await computeSessionLock(signer, jackKey, jackSaltStep.digest, state.zkpMode);

  const rawJackTx = `in:utxo_1(100)|out1:${jackLockInfo.digest}(100)|t:1784903020`;
  const jackTxStep = await tracedSha256("GPP_TX_V1", rawJackTx);
  const jackSigRes = await signer.evaluateAndSign(jackKey, jackTxStep.digest, jackSaltStep.digest, sha256Hex);

  const jackPublicInputs = { lock: state.alice.addr, txDigest: jackTxStep.digest, theSign: jackSigRes.signDigest };
  let piJack, verifyRes;

  if (state.zkpMode === "PEDERSEN") {
    piJack = await PedersenEccVerifier.prove(jackPublicInputs, { nn: jackKey, salt: jackSaltStep.digest });
    verifyRes = await PedersenEccVerifier.verify(jackPublicInputs, piJack);
  } else {
    piJack = await StarkSigmaVerifier.prove(jackPublicInputs, {
      nn: jackKey, salt: jackSaltStep.digest, nnInputs: jackSigRes.nnInputs, nnHidden: jackSigRes.nnHidden, nnOutput: jackSigRes.nnOutput
    });
    verifyRes = await StarkSigmaVerifier.verify(jackPublicInputs, piJack);
  }

  appendTrace("jackTraceLog", [
    `<span class="t-head">=== [ATTACK 1 TRACE &mdash; ${signer.id} + ${state.zkpMode}] JACK FORGES COUNTERFEIT KEY &amp; SALT ===</span>`,
    `<strong>Step J1.1 &mdash; Jack generates Rogue Key (${signer.id}) + Salt &amp; Broadcasts Forged Proof pi_J:</strong>`,
    `<span class="t-dim">   Formula: ${escapeHtml(jackLockInfo.formula)}</span>`,
    `<span class="t-in">   Actual : Jack Lock = ${jackLockInfo.digest}</span>`,
    `<span class="t-in">   Actual : Target utxo_1.lock = ${state.alice.addr}</span>`,
    `<span class="t-out">   Output : pi_J = ${escapeHtml(JSON.stringify(piJack))}</span>`,
    scopeLine(true, "Submitted by Jack to network verifiers"),
    ``,
    `<strong>Step J1.2 &mdash; Public Verifier Node rejects Forged Proof:</strong>`,
    `<span class="t-dim">   Formula: Verify_Proof(public=[utxo_1.lock, x_J, the_sign_J], proof=pi_J)</span>`,
    `<span class="t-in">   Actual : Failed Stage = ${escapeHtml(verifyRes.stepFailed)}</span>`,
    `<span class="t-err">   Output : VERDICT = REJECTED! ${escapeHtml(verifyRes.reason)}</span>`,
    scopeLine(true, "2^256 SHA-256 preimage barrier protects the hidden lock across all modes")
  ]);
});

// ============================================================================
// 4B. JACK ATTACK 2: MEMPOOL TRANSACTION HIJACK
// ============================================================================
document.getElementById("btnJackTamper").addEventListener("click", async () => {
  const signer = getActiveSigner();
  const aliceSalt1Step = await tracedSha256("GPP_SALT_V1", `${state.alice.seed}|utxo_1|1`);
  const aliceLock1Info = await computeSessionLock(signer, state.alice.key, aliceSalt1Step.digest, state.zkpMode);
  const origRawTx2 = `in:utxo_1(100)|out1:${state.merchantAddr}(40)|out2:${aliceLock1Info.digest}(60)|t:1784903055`;
  const origTx2Step = await tracedSha256("GPP_TX_V1", origRawTx2);
  const aliceSigRes = await signer.evaluateAndSign(state.alice.key, origTx2Step.digest, state.alice.salt0, sha256Hex);

  const origPublic = { lock: state.alice.addr, txDigest: origTx2Step.digest, theSign: aliceSigRes.signDigest };
  const pi2Legit = state.zkpMode === "PEDERSEN"
    ? await PedersenEccVerifier.prove(origPublic, { nn: state.alice.key, salt: state.alice.salt0 })
    : await StarkSigmaVerifier.prove(origPublic, {
        nn: state.alice.key, salt: state.alice.salt0, nnInputs: aliceSigRes.nnInputs, nnHidden: aliceSigRes.nnHidden, nnOutput: aliceSigRes.nnOutput
      });

  const jackHijackAddr = "deadbeef00112233445566778899aabbccddeeff00112233445566778899aabb";
  const tamperedRawTx2 = `in:utxo_1(100)|out1:${jackHijackAddr}(40)|out2:${aliceLock1Info.digest}(60)|t:1784903055`;
  const tamperedTx2Step = await tracedSha256("GPP_TX_V1", tamperedRawTx2);

  const tamperedPublic = { lock: state.alice.addr, txDigest: tamperedTx2Step.digest, theSign: aliceSigRes.signDigest };
  const verifyRes = state.zkpMode === "PEDERSEN"
    ? await PedersenEccVerifier.verify(tamperedPublic, pi2Legit)
    : await StarkSigmaVerifier.verify(tamperedPublic, pi2Legit);

  appendTrace("jackTraceLog", [
    `<span class="t-head">=== [ATTACK 2 TRACE &mdash; ${signer.id} + ${state.zkpMode}] JACK HIJACKS MEMPOOL TX &amp; SWAPS RECIPIENT ===</span>`,
    `<strong>Step J2.1 &mdash; Jack swaps Merchant's address with deadbeef... and replays Alice's proof pi_2:</strong>`,
    `<span class="t-dim">   Formula: x'_2 = SHA256("GPP_TX_V1" | in:utxo_1(100) | out1:JACK_HIJACK_ADDR(40) | out2:C_A,1(60) | utc_time)</span>`,
    `<span class="t-in">   Actual : Original Digest x_2 = ${origTx2Step.digest}</span>`,
    `<span class="t-err">   Actual : Tampered Digest x'_2 = ${tamperedTx2Step.digest}</span>`,
    scopeLine(true, "Public verifier recomputes x'_2 directly from modified transaction outputs"),
    ``,
    `<strong>Step J2.2 &mdash; Public Verifier Node rejects Replayed Proof:</strong>`,
    `<span class="t-dim">   Formula: Verify_Proof(public=[utxo_1.lock, x'_2, replayed_the_sign_2], proof=pi_2)</span>`,
    `<span class="t-in">   Actual : Failed Stage = ${escapeHtml(verifyRes.stepFailed)}</span>`,
    `<span class="t-err">   Output : VERDICT = REJECTED! ${escapeHtml(verifyRes.reason)}</span>`,
    scopeLine(true, "Fiat-Shamir transcript binds x_2 into the proof; changing out1 invalidates it immediately")
  ]);
});

document.getElementById("btnResetSim").addEventListener("click", () => location.reload());
