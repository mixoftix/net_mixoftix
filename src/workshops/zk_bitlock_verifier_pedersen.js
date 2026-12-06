// pedersen_ecc_verifier.js — Slice 1: secp256k1 Curve Math, Even-Y X-Only Lift & SHA-256
(function (global) {
  "use strict";

  const P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn;
  const N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
  const G = {
    x: 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n,
    y: 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n
  };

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
    if (p1.x === p2.x) {
      return p1.y === p2.y ? pointDouble(p1) : null;
    }
    const slope = mod((p2.y - p1.y) * invMod(p2.x - p1.x));
    const rx = mod(slope * slope - p1.x - p2.x);
    const ry = mod(slope * (p1.x - rx) - p1.y);
    return { x: rx, y: ry };
  }

  function scalarMul(k, pt) {
    let scalar = mod(k, N);
    let res = null, addend = pt;
    while (scalar > 0n) {
      if (scalar & 1n) res = pointAdd(res, addend);
      addend = pointDouble(addend);
      scalar >>= 1n;
    }
    return res;
  }

  function compressPoint(pt) {
    if (!pt) return "00".repeat(33);
    const prefix = (pt.y % 2n === 0n) ? "02" : "03";
    return prefix + pt.x.toString(16).padStart(64, "0");
  }

  // Lift 32-byte X-only hex (64 chars) to secp256k1 point with EVEN Y coordinate
  function liftEvenX(xHex) {
    if (!xHex || xHex.length !== 64) return null;
    const x = BigInt("0x" + xHex);
    if (x >= P) return null;
    const y2 = mod(x * x * x + 7n);
    let y = powMod(y2, (P + 1n) / 4n);
    if (mod(y * y) !== y2) return null;
    if (y % 2n !== 0n) y = P - y;
    return { x, y };
  }

  function sha256SyncFallback(ascii) {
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
      words[i >> 2] |= ascii.charCodeAt(i) << (((3 - i) % 4) * 8);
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

  async function sha256(msg) {
    if (global.crypto && global.crypto.subtle) {
      const buf = new TextEncoder().encode(msg);
      const digest = await global.crypto.subtle.digest("SHA-256", buf);
      return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
    }
    return sha256SyncFallback(msg);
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
  // pedersen_ecc_verifier.js — Slice 2: Single-Scalar One-Time Lock, 96B Prover & Verifier

  /**
   * Fold NN scalar v_n and one-time blinder r_n into session scalar k_n = (v_n + r_n) mod N,
   * compute even-Y point C_n = k_n * G (32B X-only), and wrap behind SHA-256 while unspent.
   */
  async function createOneTimeLock(nn, oneTimeSaltHex) {
    const serialNN = `mod:${nn.mod};W1:${JSON.stringify(nn.W1)};B1:${JSON.stringify(nn.B1)};W2:${JSON.stringify(nn.W2)};B2:${JSON.stringify(nn.B2)}`;
    const vDigest = await sha256(`GPP_NN_SCALAR_V1|${serialNN}`);
    const rDigest = await sha256(`GPP_BLIND_V1|${oneTimeSaltHex}`);

    const vScalar = mod(BigInt("0x" + vDigest), N - 1n) + 1n;
    const rScalar = mod(BigInt("0x" + rDigest), N - 1n) + 1n;
    let kScalar = mod(vScalar + rScalar, N);
    if (kScalar === 0n) kScalar = 1n;

    let C_pt = scalarMul(kScalar, G);
    if (C_pt.y % 2n !== 0n) {
      kScalar = mod(N - kScalar, N);
      C_pt = { x: C_pt.x, y: P - C_pt.y };
    }

    const revealedCX = C_pt.x.toString(16).padStart(64, "0");
    const lockHash = await sha256(`GPP_PEDERSEN_LOCK_V1|${revealedCX}`);

    return {
      lockHash,
      revealedCX,
      kScalarHex: kScalar.toString(16).padStart(64, "0")
    };
  }

  /**
   * PROVER: Produces a 96-byte standalone permanent proof:
   * revealedC_X (32B) || challenge_e (32B) || s (32B) = 96 bytes
   */
  async function prove(publicInputs, privateWitness) {
    const { lock, txDigest, theSign } = publicInputs;
    const { nn, salt } = privateWitness;

    const session = await createOneTimeLock(nn, salt);
    const kScalar = BigInt("0x" + session.kScalarHex);

    // Ephemeral nonce R = u * G (recovered by verifier; zero extra bytes on-chain)
    const u = randomScalar();
    const R_pt = scalarMul(u, G);
    const R_compressed = compressPoint(R_pt);

    const fsDigest = await sha256(
      `GPP_SCHNORR_FS_V1|${lock}|${session.revealedCX}|${R_compressed}|${txDigest}|${theSign}`
    );
    const e = mod(BigInt("0x" + fsDigest), N);
    const s = mod(u + e * kScalar, N);

    return {
      protocol: "GPP-SCHNORR-XONLY-96B-V1",
      wireBytes: 96,
      permanentOnChainBytes: 96,
      revealedC_X: session.revealedCX,
      challenge_e: e.toString(16).padStart(64, "0"),
      s: s.toString(16).padStart(64, "0")
    };
  }

  /**
   * VERIFIER: Runs strictly on PUBLIC data + 96-byte on-chain proof (zero trust, zero batch coupling)
   * 1) Checks SHA256("GPP_PEDERSEN_LOCK_V1|" + revealedC_X) == lock
   * 2) Recovers R' = s*G - e*C_n and checks SHA256(... || compress(R')) mod N == challenge_e
   */
  async function verify(publicInputs, proof) {
    const { lock, txDigest, theSign } = publicInputs;
    if (!proof || proof.protocol !== "GPP-SCHNORR-XONLY-96B-V1") {
      return { valid: false, stepFailed: "Format Check", reason: "Invalid 96-byte single-scalar proof format." };
    }

    const recomputedLock = await sha256(`GPP_PEDERSEN_LOCK_V1|${proof.revealedC_X}`);
    if (recomputedLock !== lock) {
      return {
        valid: false,
        stepFailed: "SHA-256 Lock Preimage Check",
        reason: "SHA256(revealed C_n X-only) does not match target UTXO lock.",
        recomputedLock
      };
    }

    const C_pt = liftEvenX(proof.revealedC_X);
    if (!C_pt) {
      return { valid: false, stepFailed: "X-Only Point Lift", reason: "Invalid 32-byte X-only coordinate on secp256k1." };
    }

    const e = BigInt("0x" + proof.challenge_e);
    const s = BigInt("0x" + proof.s);
    const negE = mod(N - e, N);

    // Recover R' = s*G - e*C_n
    const R_recovered = pointAdd(scalarMul(s, G), scalarMul(negE, C_pt));
    const R_rec_compressed = compressPoint(R_recovered);

    const recomputedFs = await sha256(
      `GPP_SCHNORR_FS_V1|${lock}|${proof.revealedC_X}|${R_rec_compressed}|${txDigest}|${theSign}`
    );
    const recomputedE = mod(BigInt("0x" + recomputedFs), N);

    if (recomputedE !== e) {
      return {
        valid: false,
        stepFailed: "Challenge Recovery (SHA256(s*G - e*C_n) == e)",
        reason: "Recovered challenge mismatch (transaction digest tampered or invalid opening scalar).",
        recomputedChallenge: recomputedE.toString(16).padStart(64, "0")
      };
    }

    return {
      valid: true,
      recomputedLock,
      recomputedChallenge: recomputedE.toString(16).padStart(64, "0"),
      recoveredRHex: R_rec_compressed,
      reason: "VALID 96B STANDALONE ON-CHAIN PROOF (Lock Matched & R' Recovered; Permanent Archival Ready)"
    };
  }

  global.PedersenEccVerifier = { createOneTimeLock, prove, verify };
})(window);
