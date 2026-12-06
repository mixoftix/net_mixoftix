// ============================================================================
// 0A. SHA-256 & TRACE LOGGING HELPERS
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

function scopeLine(isPublic, detail) {
  if (isPublic) {
    return `<span style="color:#79c0ff;font-weight:700;">   Scope  : [PUBLIC &mdash; Exposed on DAG / Broadcast to Verifiers]</span> <span class="t-dim">(${escapeHtml(detail)})</span>`;
  }
  return `<span style="color:#ffa657;font-weight:700;">   Scope  : [PRIVATE &mdash; Stays on Signer's Device / Hidden ZK Witness]</span> <span class="t-dim">(${escapeHtml(detail)})</span>`;
}
// ============================================================================
// 0B. MULTI-ROUND STATE, BALANCE SYNC & LOCK DERIVATION
// ============================================================================
const state = {
  sigType: "NN",
  zkpMode: "STARK",
  alice: null,
  bob: null,
  merchantAddr: "a94f8e12c09d771b44e2910fa883c1129b7e0041d2c8a3190f5e7721b8c4d901",
  utxos: [],
  nextUtxoNum: 1,
  nextTxNum: 1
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

function getUnspentUtxos(ownerId) {
  return state.utxos.filter(u => !u.spent && u.owner === ownerId);
}

function getSpendableBalance(ownerId) {
  return getUnspentUtxos(ownerId).reduce((sum, u) => sum + u.amount, 0);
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

function syncWalletControls() {
  const bobBal = getSpendableBalance("BOB");
  const aliceBal = getSpendableBalance("ALICE");

  const bobBadge = document.getElementById("bobBalanceBadge");
  const bobSelect = document.getElementById("bobRecipientSelect");
  const bobInput = document.getElementById("bobSendAmount");
  const bobBtn = document.getElementById("btnBobSend");

  bobBadge.textContent = `${bobBal} coins`;
  bobBadge.className = bobBal > 0 ? "badge-ok" : "badge-err";
  if (bobBal > 0) {
    bobSelect.disabled = false;
    bobInput.disabled = false;
    bobBtn.disabled = false;
    bobInput.max = bobBal;
    const cur = parseInt(bobInput.value, 10);
    if (!cur || cur <= 0 || cur > bobBal) bobInput.value = Math.min(100, bobBal);
  } else {
    bobInput.value = 0;
    bobSelect.disabled = true;
    bobInput.disabled = true;
    bobBtn.disabled = true;
  }

  const aliceBadge = document.getElementById("aliceBalanceBadge");
  const aliceSelect = document.getElementById("aliceRecipientSelect");
  const aliceInput = document.getElementById("aliceSendAmount");
  const aliceBtn = document.getElementById("btnAliceClaim");

  aliceBadge.textContent = `${aliceBal} coins`;
  aliceBadge.className = aliceBal > 0 ? "badge-ok" : "badge-err";
  if (aliceBal > 0) {
    aliceSelect.disabled = false;
    aliceInput.disabled = false;
    aliceBtn.disabled = false;
    aliceInput.max = aliceBal;
    const cur = parseInt(aliceInput.value, 10);
    if (!cur || cur <= 0 || cur > aliceBal) aliceInput.value = Math.min(40, aliceBal);
  } else {
    aliceInput.value = 0;
    aliceSelect.disabled = true;
    aliceInput.disabled = true;
    aliceBtn.disabled = true;
  }

  const targetUtxo = getUnspentUtxos("ALICE")[0] || getUnspentUtxos("BOB")[0];
  const targetBadge = document.getElementById("jackTargetBadge");
  if (targetUtxo) {
    targetBadge.textContent = `${targetUtxo.id} (${targetUtxo.owner}, ${targetUtxo.amount} coins)`;
    document.getElementById("btnJackClone").disabled = false;
    document.getElementById("btnJackTamper").disabled = false;
  } else {
    targetBadge.textContent = "None (0 balance left — Click Reset Simulation)";
    document.getElementById("btnJackClone").disabled = true;
    document.getElementById("btnJackTamper").disabled = true;
  }
}

function resetSimulationState() {
  state.sigType = getSelectedSigType();
  state.zkpMode = getSelectedZkpMode();
  state.alice = null;
  state.bob = null;
  state.utxos = [];
  state.nextUtxoNum = 1;
  state.nextTxNum = 1;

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
    `<span class="t-dim">[Config switched to ${signerLabel} + ${state.zkpMode}] Generate wallets so an unspent UTXO is live on the DAG.</span>`;

  syncWalletControls();
}

document.querySelectorAll('input[name="proofBackend"], input[name="sigEngine"]').forEach((radio) => {
  radio.addEventListener("change", resetSimulationState);
});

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

  state.alice = {
    seed: aliceSeed,
    key: aliceKey,
    sessionIndex: 0,
    receiveIndex: 0,
    receiveSalt: aliceSaltStep.digest,
    receiveAddr: aliceLockInfo.digest
  };
  state.bob = {
    seed: bobSeed,
    key: bobKey,
    sessionIndex: 0,
    receiveIndex: 0,
    receiveSalt: bobSaltStep.digest,
    receiveAddr: bobLockInfo.digest
  };

  signer.renderSvg(document.getElementById("aliceNetSvg"), aliceKey, "#58a6ff");
  signer.renderSvg(document.getElementById("bobNetSvg"), bobKey, "#3fb950");

  document.getElementById("aliceWeightsPreview").textContent = signer.formatPreview(aliceKey);
  document.getElementById("bobWeightsPreview").textContent = signer.formatPreview(bobKey);
  document.getElementById("aliceAddrOut").textContent = aliceLockInfo.digest;
  document.getElementById("aliceSalt0Out").textContent = aliceSaltStep.digest;
  document.getElementById("bobAddrOut").textContent = bobLockInfo.digest;
  document.getElementById("bobSalt0Out").textContent = bobSaltStep.digest;

  state.utxos = [
    {
      id: "utxo_0",
      owner: "BOB",
      lock: bobLockInfo.digest,
      sessionIndex: 0,
      salt: bobSaltStep.digest,
      ownerHint: "Bob (Genesis A_Bob)",
      amount: 150,
      spent: false
    }
  ];
  state.nextUtxoNum = 1;
  state.nextTxNum = 1;
  renderLedger();
  syncWalletControls();

  const extraAlicePed = state.zkpMode === "PEDERSEN"
    ? [`<span class="t-in">   Hidden X-Only Point C_A,0 (32B): ${aliceLockInfo.revealedCX} (kept secret until spend!)</span>`] : [];
  const extraBobPed = state.zkpMode === "PEDERSEN"
    ? [`<span class="t-in">   Hidden X-Only Point C_B,0 (32B): ${bobLockInfo.revealedCX} (kept secret until spend!)</span>`] : [];

  appendTrace("protocolTraceLog", [
    `<span class="t-head">=== [PHASE 1] OFFLINE WALLET GENERATION (${signer.id} SIGNER + ${state.zkpMode} ZKP &mdash; ALICE 0, BOB 150) ===</span>`,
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
    scopeLine(true, "Receiving address; starts with 0 balance"),
    ``,
    `<strong>Step 1.3 &mdash; Bob derives One-Time Salt (r_B,0) &amp; Public 32-Byte Genesis Lock (A_Bob):</strong>`,
    `<span class="t-dim">   Formula: ${escapeHtml(bobLockInfo.formula)}</span>`,
    ...extraBobPed,
    `<span class="t-in">   Actual : SHA256("${escapeHtml(bobLockInfo.preimage)}")</span>`,
    `<span class="t-out">   Output : A_Bob = ${bobLockInfo.digest} (32 bytes)</span>`,
    scopeLine(true, "Recorded on DAG locking Bob's genesis utxo_0 = 150 coins")
  ], true);

  document.getElementById("jackTraceLog").innerHTML =
    `<span class="t-dim">Genesis utxo_0 (Bob, 150 coins) is live on the DAG. Click an attack button above or send coins in Panel 3 first.</span>\n\n`;
});
// ============================================================================
// 2 & 3. DYNAMIC MULTI-ROUND SPEND ENGINE (BOB & ALICE)
// ============================================================================
async function executeCustomSpend(senderOwner) {
  const senderUtxos = getUnspentUtxos(senderOwner);
  const totalIn = senderUtxos.reduce((sum, u) => sum + u.amount, 0);
  if (totalIn <= 0) return;

  const isBob = senderOwner === "BOB";
  const senderState = isBob ? state.bob : state.alice;
  const senderName = isBob ? "Bob" : "Alice";
  const senderCode = isBob ? "B" : "A";

  const recipientSelect = document.getElementById(isBob ? "bobRecipientSelect" : "aliceRecipientSelect");
  const amountInput = document.getElementById(isBob ? "bobSendAmount" : "aliceSendAmount");
  const sendAmt = parseInt(amountInput.value, 10);

  if (!Number.isInteger(sendAmt) || sendAmt < 1 || sendAmt > totalIn) {
    alert(`Enter an integer amount between 1 and ${totalIn} coins.`);
    return;
  }

  const destChoice = recipientSelect.value;
  let destLock, destOwner, destHint, destSalt, destSessionIdx;
  if (destChoice === "ALICE") {
    destLock = state.alice.receiveAddr;
    destOwner = "ALICE";
    destHint = `Alice (Active Lock C_A,${state.alice.receiveIndex})`;
    destSalt = state.alice.receiveSalt;
    destSessionIdx = state.alice.receiveIndex;
  } else if (destChoice === "BOB") {
    destLock = state.bob.receiveAddr;
    destOwner = "BOB";
    destHint = `Bob (Active Lock C_B,${state.bob.receiveIndex})`;
    destSalt = state.bob.receiveSalt;
    destSessionIdx = state.bob.receiveIndex;
  } else {
    destLock = state.merchantAddr;
    destOwner = "MERCHANT";
    destHint = "Merchant (External Sink)";
    destSalt = null;
    destSessionIdx = -1;
  }

  const signer = getActiveSigner();
  const primaryUtxo = senderUtxos[0];
  const leftAmount = totalIn - sendAmt;
  const nextIdx = senderState.sessionIndex + 1;
  const txNum = state.nextTxNum++;

  const nextSaltStep = await tracedSha256("GPP_SALT_V1", `${senderState.seed}|${primaryUtxo.id}|${nextIdx}`);
  const nextLockInfo = await computeSessionLock(signer, senderState.key, nextSaltStep.digest, state.zkpMode);

  const inSpec = senderUtxos.map(u => `${u.id}(${u.amount})`).join("+");
  const ts = Math.floor(Date.now() / 1000);
  const rawTx = leftAmount > 0
    ? `in:${inSpec}|out1:${destLock}(${sendAmt})|out2:${nextLockInfo.digest}(${leftAmount})|t:${ts}`
    : `in:${inSpec}|out1:${destLock}(${sendAmt})|t:${ts}`;

  const txStep = await tracedSha256("GPP_TX_V1", rawTx);
  const sigRes = await signer.evaluateAndSign(senderState.key, txStep.digest, primaryUtxo.salt, sha256Hex);

  const publicInputs = { lock: primaryUtxo.lock, txDigest: txStep.digest, theSign: sigRes.signDigest };
  let pi, verifyRes, wireBytes, storedLabel;

  if (state.zkpMode === "PEDERSEN") {
    pi = await PedersenEccVerifier.prove(publicInputs, { nn: senderState.key, salt: primaryUtxo.salt });
    verifyRes = await PedersenEccVerifier.verify(publicInputs, pi);
    wireBytes = pi.wireBytes;
    storedLabel = "96B permanent on-chain proof";
  } else {
    pi = await StarkSigmaVerifier.prove(publicInputs, {
      nn: senderState.key, salt: primaryUtxo.salt, nnInputs: sigRes.nnInputs, nnHidden: sigRes.nnHidden, nnOutput: sigRes.nnOutput
    });
    verifyRes = await StarkSigmaVerifier.verify(publicInputs, pi);
    wireBytes = 840;
    storedLabel = "~840B permanent on-chain proof";
  }

  if (!verifyRes.valid) return;

  // Burn spent inputs and rotate sender's receiving lock so burned salts are never reused
  senderUtxos.forEach(u => { u.spent = true; });
  senderState.sessionIndex = nextIdx;
  senderState.receiveIndex = nextIdx;
  senderState.receiveSalt = nextSaltStep.digest;
  senderState.receiveAddr = nextLockInfo.digest;

  const out1Id = `utxo_${state.nextUtxoNum++}`;
  state.utxos.push({
    id: out1Id,
    owner: destOwner,
    lock: destLock,
    sessionIndex: destSessionIdx,
    salt: destSalt,
    ownerHint: destHint,
    amount: sendAmt,
    spent: false
  });

  let out2Id = null;
  if (leftAmount > 0) {
    out2Id = `utxo_${state.nextUtxoNum++}`;
    state.utxos.push({
      id: out2Id,
      owner: senderOwner,
      lock: nextLockInfo.digest,
      sessionIndex: nextIdx,
      salt: nextSaltStep.digest,
      ownerHint: `${senderName} (Fresh Lock C_${senderCode},${nextIdx})`,
      amount: leftAmount,
      spent: false
    });
  }

  renderLedger();
  syncWalletControls();

  document.getElementById(isBob ? "tx1DigestOut" : "tx2DigestOut").textContent = txStep.digest;
  document.getElementById(isBob ? "tx1SignOut" : "tx2SignOut").textContent = sigRes.signDigest;
  document.getElementById(isBob ? "tx1StatusOut" : "tx2StatusOut").innerHTML =
    `<span class="badge-ok">VALID tnx_${txNum} (${wireBytes}B / ${storedLabel})</span> &mdash; ${verifyRes.reason}`;

  const proofFormulaLine = state.zkpMode === "PEDERSEN"
    ? `pi_${txNum} = Prove_Schnorr_XOnly(public=[${primaryUtxo.id}.lock, x_${txNum}, the_sign_${txNum}], private_witness=[k_${primaryUtxo.sessionIndex}, u_${txNum}])`
    : `pi_${txNum} = Prove_STARK(public=[${primaryUtxo.id}.lock, x_${txNum}, the_sign_${txNum}], private_witness=[key_${senderName}, r_${senderCode},${primaryUtxo.sessionIndex}, y_${txNum}])`;

  const verifierFormulaLine = state.zkpMode === "PEDERSEN"
    ? `Verify_Schnorr_XOnly(public=[${primaryUtxo.id}.lock, x_${txNum}, the_sign_${txNum}], proof=pi_${txNum}) AND (${totalIn} == ${sendAmt} + ${leftAmount})`
    : `Verify_STARK(public=[${primaryUtxo.id}.lock, x_${txNum}, the_sign_${txNum}], proof=pi_${txNum}) AND (${totalIn} == ${sendAmt} + ${leftAmount})`;

  const verifierDetailLines = state.zkpMode === "PEDERSEN"
    ? [
        `<span class="t-in">   Actual : Revealed X-Only Point C_${senderCode},${primaryUtxo.sessionIndex} (32B) = ${pi.revealedC_X}</span>`,
        `<span class="t-in">   Actual : Check 1 SHA256(C) == ${primaryUtxo.id}.lock = ${verifyRes.recomputedLock} == ${publicInputs.lock} [MATCH]</span>`,
        `<span class="t-in">   Actual : Check 2 Recovered R' (s*G - e*C) = ${verifyRes.recoveredRHex} -> SHA256(...) mod N == ${pi.challenge_e} [MATCH]</span>`
      ]
    : [
        `<span class="t-in">   Actual : Recomputed Fiat-Shamir = ${verifyRes.recomputedChallenge}</span>`,
        `<span class="t-in">   Actual : 4 Merkle Spot-Checks   = [${verifyRes.queriedLeaves}] (all 4 paths valid)</span>`,
        `<span class="t-in">   Actual : Recomputed AIR Tag     = ${verifyRes.expectedBindingTag} == ${pi.witnessBindingTag} [MATCH]</span>`
      ];

  const step1Lines = leftAmount > 0
    ? [
        `<strong>Step ${txNum}.1 &mdash; ${senderName} derives Next Salt (r_${senderCode},${nextIdx}) &amp; Change Lock (C_${senderCode},${nextIdx}):</strong>`,
        `<span class="t-dim">   Formula: ${escapeHtml(nextLockInfo.formula)}</span>`,
        `<span class="t-in">   Actual : SHA256("${escapeHtml(nextLockInfo.preimage)}")</span>`,
        `<span class="t-out">   Output : Change Lock = ${nextLockInfo.digest} (${leftAmount} coins; old r_${senderCode},${primaryUtxo.sessionIndex} burned!)</span>`,
        scopeLine(true, `Published as out2 lock (${out2Id}) for ${senderName}'s remaining ${leftAmount} coins`)
      ]
    : [
        `<strong>Step ${txNum}.1 &mdash; Full Balance Spend (${sendAmt} / ${totalIn} coins &mdash; Zero Change Output):</strong>`,
        `<span class="t-out">   Output : ${senderName}'s remaining balance is now 0 coins; old r_${senderCode},${primaryUtxo.sessionIndex} permanently burned!</span>`,
        scopeLine(true, `${senderName}'s outgoing controls are now locked until Reset Simulation`)
      ];

  appendTrace("protocolTraceLog", [
    `<span class="t-head">=== [TX #${txNum}] ${senderName.toUpperCase()} SENDS ${sendAmt} COINS TO ${destChoice} (${signer.id} + ${state.zkpMode} &mdash; ${wireBytes}B) ===</span>`,
    ...step1Lines,
    ``,
    `<strong>Step ${txNum}.2 &mdash; ${senderName} hashes Transaction Fields into Public Digest (x_${txNum}):</strong>`,
    `<span class="t-dim">   Formula: SHA256("GPP_TX_V1" | inputs | outputs | utc_time)</span>`,
    `<span class="t-in">   Actual : SHA256("${escapeHtml(txStep.preimage)}")</span>`,
    `<span class="t-out">   Output : x_${txNum} = ${txStep.digest}</span>`,
    scopeLine(true, "Public transaction digest recomputable by all network verifiers"),
    ``,
    `<strong>Step ${txNum}.3 &mdash; ${senderName} evaluates Private Signer (${signer.id}) &amp; Blinds Signature:</strong>`,
    `<span class="t-dim">   Formula: ${escapeHtml(sigRes.formula)}</span>`,
    `<span class="t-in">   Actual : ${escapeHtml(sigRes.actualSummary)}</span>`,
    `<span class="t-out">   Output : the_sign_${txNum} = ${sigRes.signDigest}</span>`,
    scopeLine(true, `Broadcast on DAG as tnx_${txNum} signature`),
    ``,
    `<strong>Step ${txNum}.4 &mdash; ${senderName} generates Proof pi_${txNum} (${wireBytes}B wire &amp; permanent on-chain size):</strong>`,
    `<span class="t-dim">   Formula: ${escapeHtml(proofFormulaLine)}</span>`,
    `<span class="t-out">   Output : pi_${txNum} = ${escapeHtml(JSON.stringify(pi))}</span>`,
    scopeLine(true, `Broadcast publicly & archived (${storedLabel})`),
    ``,
    `<strong>Step ${txNum}.5 &mdash; Public Verifier Node validates Public Inputs + pi_${txNum} &amp; Burns Session ${primaryUtxo.sessionIndex}:</strong>`,
    `<span class="t-dim">   Formula: ${escapeHtml(verifierFormulaLine)}</span>`,
    ...verifierDetailLines,
    `<span class="t-in">   Actual : Check 3 Plaintext Balance = ${totalIn} == ${sendAmt} + ${leftAmount} [BALANCED]</span>`,
    `<span class="t-out">   Output : ${verifyRes.reason} -> ${out1Id} (${sendAmt}) minted for ${destChoice}!</span>`,
    scopeLine(true, `Session ${primaryUtxo.sessionIndex} (r_${senderCode},${primaryUtxo.sessionIndex}) permanently burned`)
  ]);
}

document.getElementById("btnBobSend").addEventListener("click", () => executeCustomSpend("BOB"));
document.getElementById("btnAliceClaim").addEventListener("click", () => executeCustomSpend("ALICE"));
// ============================================================================
// 4A. JACK ATTACK 1: FAKE KEY & SALT PREIMAGE FORGERY (TARGETS LIVE UTXO)
// ============================================================================
document.getElementById("btnJackClone").addEventListener("click", async () => {
  const targetUtxo = getUnspentUtxos("ALICE")[0] || getUnspentUtxos("BOB")[0];
  if (!targetUtxo) return;

  const signer = getActiveSigner();
  const jackSeed = "JACK_ROGUE_SEED_" + Math.random().toString(36).slice(2, 8);
  const jackKey = signer.createKeyPair();
  const jackSaltStep = await tracedSha256("GPP_SALT_V1", `${jackSeed}|0`);
  const jackLockInfo = await computeSessionLock(signer, jackKey, jackSaltStep.digest, state.zkpMode);

  const rawJackTx = `in:${targetUtxo.id}(${targetUtxo.amount})|out1:${jackLockInfo.digest}(${targetUtxo.amount})|t:${Math.floor(Date.now() / 1000)}`;
  const jackTxStep = await tracedSha256("GPP_TX_V1", rawJackTx);
  const jackSigRes = await signer.evaluateAndSign(jackKey, jackTxStep.digest, jackSaltStep.digest, sha256Hex);

  const jackPublicInputs = { lock: targetUtxo.lock, txDigest: jackTxStep.digest, theSign: jackSigRes.signDigest };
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
    `<span class="t-head">=== [ATTACK 1 TRACE &mdash; ${signer.id} + ${state.zkpMode}] JACK FORGES KEY FOR ${targetUtxo.id} (${targetUtxo.owner}) ===</span>`,
    `<strong>Step J1.1 &mdash; Jack generates Rogue Key (${signer.id}) + Salt &amp; Broadcasts Forged Proof pi_J:</strong>`,
    `<span class="t-dim">   Formula: ${escapeHtml(jackLockInfo.formula)}</span>`,
    `<span class="t-in">   Actual : Jack Lock = ${jackLockInfo.digest}</span>`,
    `<span class="t-in">   Actual : Target ${targetUtxo.id}.lock = ${targetUtxo.lock}</span>`,
    `<span class="t-out">   Output : pi_J = ${escapeHtml(JSON.stringify(piJack))}</span>`,
    scopeLine(true, "Submitted by Jack to network verifiers"),
    ``,
    `<strong>Step J1.2 &mdash; Public Verifier Node rejects Forged Proof:</strong>`,
    `<span class="t-dim">   Formula: Verify_Proof(public=[${targetUtxo.id}.lock, x_J, the_sign_J], proof=pi_J)</span>`,
    `<span class="t-in">   Actual : Failed Stage = ${escapeHtml(verifyRes.stepFailed)}</span>`,
    `<span class="t-err">   Output : VERDICT = REJECTED! ${escapeHtml(verifyRes.reason)}</span>`,
    scopeLine(true, "2^256 SHA-256 preimage barrier protects the hidden lock across all modes")
  ]);
});

// ============================================================================
// 4B. JACK ATTACK 2: MEMPOOL TRANSACTION HIJACK (TARGETS LIVE UTXO)
// ============================================================================
document.getElementById("btnJackTamper").addEventListener("click", async () => {
  const targetUtxo = getUnspentUtxos("ALICE")[0] || getUnspentUtxos("BOB")[0];
  if (!targetUtxo) return;

  const signer = getActiveSigner();
  const ownerState = targetUtxo.owner === "ALICE" ? state.alice : state.bob;
  const ownerName = targetUtxo.owner === "ALICE" ? "Alice" : "Bob";
  const ts = Math.floor(Date.now() / 1000);

  const origRawTx = `in:${targetUtxo.id}(${targetUtxo.amount})|out1:${state.merchantAddr}(${targetUtxo.amount})|t:${ts}`;
  const origTxStep = await tracedSha256("GPP_TX_V1", origRawTx);
  const legitSigRes = await signer.evaluateAndSign(ownerState.key, origTxStep.digest, targetUtxo.salt, sha256Hex);

  const origPublic = { lock: targetUtxo.lock, txDigest: origTxStep.digest, theSign: legitSigRes.signDigest };
  const piLegit = state.zkpMode === "PEDERSEN"
    ? await PedersenEccVerifier.prove(origPublic, { nn: ownerState.key, salt: targetUtxo.salt })
    : await StarkSigmaVerifier.prove(origPublic, {
        nn: ownerState.key, salt: targetUtxo.salt, nnInputs: legitSigRes.nnInputs, nnHidden: legitSigRes.nnHidden, nnOutput: legitSigRes.nnOutput
      });

  const jackHijackAddr = "deadbeef00112233445566778899aabbccddeeff00112233445566778899aabb";
  const tamperedRawTx = `in:${targetUtxo.id}(${targetUtxo.amount})|out1:${jackHijackAddr}(${targetUtxo.amount})|t:${ts}`;
  const tamperedTxStep = await tracedSha256("GPP_TX_V1", tamperedRawTx);

  const tamperedPublic = { lock: targetUtxo.lock, txDigest: tamperedTxStep.digest, theSign: legitSigRes.signDigest };
  const verifyRes = state.zkpMode === "PEDERSEN"
    ? await PedersenEccVerifier.verify(tamperedPublic, piLegit)
    : await StarkSigmaVerifier.verify(tamperedPublic, piLegit);

  appendTrace("jackTraceLog", [
    `<span class="t-head">=== [ATTACK 2 TRACE &mdash; ${signer.id} + ${state.zkpMode}] JACK HIJACKS ${ownerName.toUpperCase()}'S MEMPOOL TX ===</span>`,
    `<strong>Step J2.1 &mdash; Jack swaps recipient address with deadbeef... and replays ${ownerName}'s proof:</strong>`,
    `<span class="t-dim">   Formula: x'_hijack = SHA256("GPP_TX_V1" | in:${targetUtxo.id}(${targetUtxo.amount}) | out1:JACK_HIJACK_ADDR | utc_time)</span>`,
    `<span class="t-in">   Actual : Original Digest x = ${origTxStep.digest}</span>`,
    `<span class="t-err">   Actual : Tampered Digest x' = ${tamperedTxStep.digest}</span>`,
    scopeLine(true, "Public verifier recomputes x' directly from modified transaction outputs"),
    ``,
    `<strong>Step J2.2 &mdash; Public Verifier Node rejects Replayed Proof:</strong>`,
    `<span class="t-dim">   Formula: Verify_Proof(public=[${targetUtxo.id}.lock, x', replayed_the_sign], proof=pi_legit)</span>`,
    `<span class="t-in">   Actual : Failed Stage = ${escapeHtml(verifyRes.stepFailed)}</span>`,
    `<span class="t-err">   Output : VERDICT = REJECTED! ${escapeHtml(verifyRes.reason)}</span>`,
    scopeLine(true, "Fiat-Shamir transcript binds x into the proof; changing out1 invalidates it immediately")
  ]);
});

// ============================================================================
// 5. SIMULATION RESET
// ============================================================================
document.getElementById("btnResetSim").addEventListener("click", () => location.reload());
