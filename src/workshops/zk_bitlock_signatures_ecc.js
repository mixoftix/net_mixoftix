// zk_bitlock_signatures_ecc.js - Slice 2A: Classic Bitcoin ECC (secp256k1) Inner Signer & SVG
(function (global) {
  "use strict";

  const P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn;
  const N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
  const G = {
    x: 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n,
    y: 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n
  };
  const PRIME_MOD = 251;

  const mod = (a, m = P) => ((a % m) + m) % m;

  function powMod(base, exp, m = P) {
    let res = 1n, b = mod(base, m), e = exp;
    while (e > 0n) {
      if (e & 1n) res = mod(res * b, m);
      b = mod(b * b, m);
      e >>= 1n;
    }
    return res;
  }

  const invMod = (a, m = P) => powMod(a, m - 2n, m);

  function pointDouble(pt) {
    if (!pt || pt.y === 0n) return null;
    const slope = mod(3n * pt.x * pt.x * invMod(2n * pt.y));
    const rx = mod(slope * slope - 2n * pt.x);
    const ry = mod(slope * (pt.x - rx) - pt.y);
    return { x: rx, y: ry };
  }

  function pointAdd(p1, p2) {
    if (!p1) return p2;
    if (!p2) return p1;
    if (p1.x === p2.x) return p1.y === p2.y ? pointDouble(p1) : null;
    const slope = mod((p2.y - p1.y) * invMod(p2.x - p1.x));
    const rx = mod(slope * slope - p1.x - p2.x);
    const ry = mod(slope * (p1.x - rx) - p1.y);
    return { x: rx, y: ry };
  }

  function scalarMul(k, pt) {
    let scalar = mod(k, N), res = null, addend = pt;
    while (scalar > 0n) {
      if (scalar & 1n) res = pointAdd(res, addend);
      addend = pointDouble(addend);
      scalar >>= 1n;
    }
    return res;
  }

  function compressPoint(pt) {
    if (!pt) return "00".repeat(33);
    return ((pt.y % 2n === 0n) ? "02" : "03") + pt.x.toString(16).padStart(64, "0");
  }

  function randomScalar() {
    const bytes = new Uint8Array(32);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 32; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
    return mod(BigInt("0x" + hex), N - 1n) + 1n;
  }

  // Deterministically encode secp256k1 keypair into canonical F_251 witness structure for ZKP compatibility
  function buildWitnessEnvelope(privHex, pubCompressedHex) {
    const seedHex = privHex + pubCompressedHex;
    const byteAt = (idx) => parseInt(seedHex.slice((idx * 2) % seedHex.length, ((idx * 2) % seedHex.length) + 2), 16) % PRIME_MOD;
    let cursor = 0;
    const matrix = (rows, cols) => Array.from({ length: rows }, () => Array.from({ length: cols }, () => byteAt(cursor++)));
    return {
      W1: matrix(4, 4),
      B1: Array.from({ length: 4 }, () => byteAt(cursor++)),
      W2: matrix(3, 4),
      B2: Array.from({ length: 3 }, () => byteAt(cursor++))
    };
  }

  function createKeyPair() {
    const d = randomScalar();
    const Q = scalarMul(d, G);
    const privHex = d.toString(16).padStart(64, "0");
    const pubCompressed = compressPoint(Q);
    const envelope = buildWitnessEnvelope(privHex, pubCompressed);

    return {
      type: "ECC",
      label: "Classic Bitcoin ECC (secp256k1 Keypair)",
      privHex,
      pubCompressed,
      mod: PRIME_MOD,
      W1: envelope.W1,
      B1: envelope.B1,
      W2: envelope.W2,
      B2: envelope.B2
    };
  }

  function serializeWitness(keyObj) {
    return `mod:${keyObj.mod};W1:${JSON.stringify(keyObj.W1)};B1:${JSON.stringify(keyObj.B1)};W2:${JSON.stringify(keyObj.W2)};B2:${JSON.stringify(keyObj.B2)}`;
  }

  function formatPreview(keyObj) {
    return `[Classic secp256k1 Private Key (Hidden Behind ZKP Lock)]\npriv_d : ${keyObj.privHex}\npub_Q  : ${keyObj.pubCompressed} (never exposed on-chain!)`;
  }

  function renderSvg(svgEl, keyObj, strokeColor) {
    const qByte = parseInt(keyObj.pubCompressed.slice(2, 4), 16);
    const qx = 175 + (qByte % 85);
    const qy = 32 + ((qByte * 7) % 85);
    svgEl.innerHTML = `
      <path d="M 55 135 Q 85 20, 145 78 T 275 28" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-opacity="0.75"/>
      <line x1="78" y1="68" x2="${qx}" y2="${qy}" stroke="${strokeColor}" stroke-dasharray="4 3" stroke-width="1.4"/>
      <circle cx="78" cy="68" r="11" fill="#161b22" stroke="${strokeColor}" stroke-width="1.5"/>
      <text x="78" y="71" text-anchor="middle" font-size="8" fill="#e6edf3">G</text>
      <circle cx="${qx}" cy="${qy}" r="13" fill="#161b22" stroke="${strokeColor}" stroke-width="1.8"/>
      <text x="${qx}" y="${qy + 3}" text-anchor="middle" font-size="8" fill="#e6edf3">d*G</text>
      <text x="160" y="144" text-anchor="middle" font-size="9" fill="#8b949e">secp256k1: Q = d*G (Cloaked Inside ZKP Witness)</text>
    `;
  }
// zk_bitlock_signatures_ecc.js - Slice 2B: secp256k1 Signing & ZKP Witness Projection
  async function evaluateAndSign(keyObj, txDigestHex, saltHex, sha256Fn) {
    const d = BigInt("0x" + keyObj.privHex);
    const kHex = await sha256Fn(`GPP_ECC_NONCE_V1|${keyObj.privHex}|${txDigestHex}|${saltHex}`);
    const k = mod(BigInt("0x" + kHex), N - 1n) + 1n;
    const R_ecc = scalarMul(k, G);
    const R_hex = compressPoint(R_ecc);

    const eHex = await sha256Fn(`GPP_ECC_CHAL_V1|${R_hex}|${keyObj.pubCompressed}|${txDigestHex}|${saltHex}`);
    const e = mod(BigInt("0x" + eHex), N);
    const s = mod(k + e * d, N);
    const sHex = s.toString(16).padStart(64, "0");

    // Project signature & salt residues into F_251 trace cells for the ZKP circuit
    const inputs = [], hidden = [], output = [];
    for (let i = 0; i < 4; i++) {
      const xb = parseInt(txDigestHex.slice(i * 2, i * 2 + 2), 16);
      const rb = parseInt(saltHex.slice(i * 2, i * 2 + 2), 16);
      const sb = parseInt(sHex.slice(i * 2, i * 2 + 2), 16);
      inputs.push((xb ^ rb) % PRIME_MOD);
      hidden.push((sb ^ rb) % PRIME_MOD);
    }
    for (let j = 0; j < 3; j++) {
      const rByte = parseInt(R_hex.slice(2 + j * 2, 4 + j * 2), 16);
      const sByte = parseInt(sHex.slice(j * 2, j * 2 + 2), 16);
      output.push((rByte ^ sByte) % PRIME_MOD);
    }

    const signPreimage = `GPP_SIGN_V1|${output.join(",")}|${saltHex}`;
    const signDigest = await sha256Fn(signPreimage);

    return {
      formula: `R_ecc=k*G ; e_ecc=SHA256(R_ecc|Q|x_n|r_n) ; s_ecc=(k+e_ecc*d) mod N ; the_sign=SHA256("GPP_SIGN_V1"|proj(R_ecc,s_ecc)|r_n)`,
      actualSummary: `Q_hidden = ${keyObj.pubCompressed} | R_ecc = ${R_hex} | s_ecc = ${sHex} -> residue = [${output.join(", ")}]`,
      signDigest,
      nnInputs: inputs,
      nnHidden: hidden,
      nnOutput: output
    };
  }

  global.ZkBitLockSigners = global.ZkBitLockSigners || {};
  global.ZkBitLockSigners.ECC = {
    id: "ECC",
    label: "Classic Bitcoin ECC (secp256k1)",
    createKeyPair,
    serializeWitness,
    formatPreview,
    renderSvg,
    evaluateAndSign
  };
})(window);
