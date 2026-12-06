<!DOCTYPE html>
<!--#INCLUDE virtual="/inc_header.asp"-->

<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Understanding ZK-BitLock</title>
  <meta name="description" content="Zero-Knowledge Public Key &amp; UTXO Lock Protection" />
  <meta name="author" content="shahiN Noursalehi" />

  <style>
    :root {
      --bg: #ffffff;
      --fg: #1a1a1a;
      --card: #f6f8fa;
      --border: #d0d7de;
      --accent: #0969da;
      --link: #0969da;
      --link-hover: #0550ae;
      --ok: #1a7f37;
      --err: #cf222e;
      --muted: #57606a;
      --log-bg: #0d1117;
      --log-fg: #e6edf3;
      --mono: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", Menlo, monospace;
    }
    body.dark {
      --bg: #0d1117;
      --fg: #e6edf3;
      --card: #161b22;
      --border: #30363d;
      --accent: #58a6ff;
      --link: #44ffff;
      --link-hover: #00cccc;
      --ok: #3fb950;
      --err: #f85149;
      --muted: #8b949e;
      --log-bg: #010409;
      --log-fg: #e6edf3;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--fg);
      max-width: 980px;
      margin: 0 auto;
      padding: 20px;
      line-height: 1.55;
    }
    header {
      text-align: center;
      border-bottom: 1px solid var(--border);
      padding-bottom: 14px;
      margin-bottom: 16px;
    }
    header h1 { margin: 4px 0; }
    header p { margin: 4px 0 8px 0; color: var(--muted); }
    .content-box {
      text-align: center;
      margin-bottom: 16px;
      font-size: 14px;
    }
    a,
    .content-box a {
      color: var(--link);
      text-decoration: underline;
      cursor: pointer;
    }
    a:hover,
    .content-box a:hover {
      color: var(--link-hover);
    }
    .panel {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 16px;
      margin-bottom: 18px;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }
    @media (max-width: 740px) {
      .grid-2 { grid-template-columns: 1fr; }
    }
    button {
      background: var(--accent);
      color: #fff;
      border: none;
      border-radius: 5px;
      padding: 8px 14px;
      cursor: pointer;
      font-weight: 600;
      margin-right: 6px;
      margin-top: 6px;
    }
    button.danger { background: var(--err); }
    button.secondary { background: var(--muted); }
    button:disabled { opacity: 0.45; cursor: not-allowed; }
    .mono {
      font-family: var(--mono);
      font-size: 12px;
      word-break: break-all;
      background: var(--bg);
      padding: 6px 8px;
      border: 1px solid var(--border);
      border-radius: 4px;
      margin-top: 4px;
    }
    .trace-box {
      font-family: var(--mono);
      font-size: 12px;
      background: var(--log-bg);
      color: var(--log-fg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 12px;
      margin-top: 10px;
      max-height: 380px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-all;
      line-height: 1.45;
    }
    .t-head { color: #58a6ff; font-weight: 700; }
    .t-in { color: #d2a8ff; }
    .t-out { color: #7ee787; }
    .t-err { color: #ff7b72; font-weight: 700; }
    .t-dim { color: #8b949e; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10px;
      font-size: 13px;
    }
    th, td {
      border: 1px solid var(--border);
      padding: 8px;
      text-align: left;
    }
    th { background: var(--bg); }
    .badge-ok { color: var(--ok); font-weight: 700; }
    .badge-err { color: var(--err); font-weight: 700; }
    .label {
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
      margin-top: 8px;
      display: block;
    }
    svg {
      width: 100%;
      height: 155px;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 4px;
      margin-top: 8px;
    }
    details { margin-top: 6px; font-size: 12px; }
    summary { cursor: pointer; color: var(--accent); font-weight: 600; }

    footer {
      text-align: center;
      border-top: 1px solid var(--border);
      margin-top: 40px;
      padding-top: 14px;
      font-size: 14px;
      color: #666;
    }
    footer p { margin: 5px 0; }
    footer a.a_orange {
      color: #ffa500;
      text-decoration: none;
    }
    footer a.a_orange:hover {
      color: #cc8400;
    }
    body.light-mode footer { color: #999; }
    body.light-mode footer a.a_orange { color: #ff4500; }
    body.light-mode footer a.a_orange:hover { color: #cc3700; }
  </style>
</head>

<body class="dark">
  <header>
    <h1>Understanding ZK-BitLock</h1>
    <p>Zero-Knowledge Public Key &amp; UTXO Lock Protection &mdash; by shahiN Noursalehi</p>
    <label style="cursor:pointer;">
      <input type="checkbox" id="darkModeToggle" checked onchange="toggleDarkMode()" /> Dark Mode
    </label>
  </header>

  <section class="content-box">
    You are here:
    <a href="/">Home</a> /
    Workshops /
    <a href="/workshops/zk_bitlock.asp">Understanding ZK-BitLock</a>
  </section>

	<!-- ONE-PARAGRAPH INTRODUCTION -->
	<div class="panel">
	  <h2>Introduction</h2>
	  <p style="margin:0;"><strong>ZK-BitLock</strong> protects UTXO-based blockchains against quantum and key-extraction attacks without bloating on-chain storage by cloaking the signer's public key behind a <strong>32-byte SHA-256 lock</strong> at rest and verifying spends through a native <strong>Zero-Knowledge Proof (ZKP)</strong> layer. Instead of revealing a reusable public key when spending coins, each transaction rotates to a fresh one-time session salt (<code>r<sub>n</sub></code>) and proves ownership of the underlying private key&mdash;whether a quantized <strong>Modular Neural Network</strong> or a classic <strong>secp256k1 ECC</strong> keypair&mdash;without ever exposing raw keys or neural weights on-chain or in the mempool.</p>
	</div>

<!-- OPEN RESEARCH & AUDIT SCOPE -->
<div class="panel">
  <h2>Open Research</h2>
  <ul>
    <li><strong>Interactive Research Prototype:</strong> <strong>ZK-BitLock</strong> is an open architectural blueprint and research laboratory prototype&mdash;not battle-tested production cryptography. Independent cryptanalysis, circuit review, and parameter feedback are actively invited.</li>
    <li><strong>Open Source Verifier &amp; Signer Modules:</strong> Full client-side source code for the <code>F<sub>251</sub></code> STARK verifier, 96-byte X-only <code>secp256k1</code> prover, and dual signature engines is published for direct audit in the <a href="https://github.com/mixoftix/net_mixoftix/tree/main/src/workshops" target="_blank" rel="noopener noreferrer">Mixoftix Workshops GitHub Repository</a> (<code>zk_bitlock_verifier_stark.js</code>, <code>zk_bitlock_verifier_pedersen.js</code>, <code>zk_bitlock_signatures_ecc.js</code>, <code>zk_bitlock_signatures_nn.js</code>, and <code>zk_bitlock.js</code>) [0.1.79].</li>
    <li><strong>Consensus Deployment Path:</strong> Unlike forkless Bitcoin Script workarounds such as PQSB, deploying a native ZKP key-cloaking layer on Bitcoin requires a soft-fork verifier opcode (e.g., a Tapscript <code>OP_SUCCESSx</code> upgrade tested on <code>regtest</code> and <code>signet</code> with strict witness-weight accounting), whereas a clean-slate DAG or Layer-1 ledger can adopt it natively.</li>
    <li><strong>Core ZKP Wrapper vs. Exploratory NN Track:</strong> The 32-byte SHA-256 UTXO lock and ZKP wrapper operate immediately with standard cryptographic witnesses (such as <code>secp256k1</code> keys or hash preimages), while the quantized <strong>Modular Neural Network</strong> signer is an experimental research track requiring formal EUF-CMA security reductions and deeper cryptanalysis.</li>
  </ul>
</div>


  <!-- DUAL ENGINE SELECTION -->
  <div class="panel">
    <strong>1. Select Inner Signature Engine (Cloaked Inside the ZKP Wrapper):</strong><br/>
    <label style="margin-right:16px; cursor:pointer;">
      <input type="radio" name="sigEngine" value="NN" checked />
      <strong>Modular Neural Network (4 &rarr; 4 &rarr; 3, mod 251)</strong> &mdash; Fault-tolerant, programmable, non-group weights
    </label>
    <br/>
    <label style="cursor:pointer;">
      <input type="radio" name="sigEngine" value="ECC" />
      <strong>Classic Bitcoin ECC (secp256k1 Keypair)</strong> &mdash; Standard <code>Q = d &middot; G</code> public key hidden by ZK-BitLock
    </label>

    <hr style="border:0; border-top:1px solid var(--border); margin:10px 0;" />

    <strong>2. Select Zero-Knowledge Proof Engine (Both Shielded Behind 32-Byte SHA-256 UTXO Locks):</strong><br/>
    <label style="margin-right:16px; cursor:pointer;">
      <input type="radio" name="proofBackend" value="STARK" checked />
      <strong>ZK-STARK (Pure Hash / Post-Quantum)</strong> &mdash; ~840 B wire &amp; permanent on-chain proof, 32 B UTXO lock
    </label>
    <br/>
    <label style="cursor:pointer;">
      <input type="radio" name="proofBackend" value="PEDERSEN" />
      <strong>Standalone Single-Scalar ECC (96B Permanent On-Chain)</strong> &mdash; 96 B wire &amp; permanent on-chain proof, 32 B UTXO lock
    </label>

    <div class="mono" id="spaceCompareMeter" style="margin-top:8px;">
      Inner Signer: <strong>Modular NN (mod 251)</strong> | ZKP Engine: <strong>ZK-STARK (F_251 Hash)</strong> | Unspent UTXO Lock: <strong>32 B</strong> | Wire &amp; Permanent On-Chain Proof: <strong>~840 B</strong>
    </div>
  </div>
  <!-- PANEL 1: OFFLINE WALLET SETUP -->
  <div class="panel">
    <h2>1. Offline Wallet Setup (Genesis Lock Generation)</h2>
    <p>Each wallet generates its private key locally and publishes only a 32-byte offline SHA-256 Genesis Lock (<code>A_0</code>). <strong>Alice starts with an empty address (0 balance)</strong> while Bob holds genesis <code>utxo_0</code> (150 coins).</p>
    <button id="btnGenWallets">Generate Alice (Empty) &amp; Bob Wallets</button>
    <button id="btnResetSim" class="secondary">Reset Simulation</button>

    <div class="grid-2" style="margin-top:12px;">
      <div>
        <strong>Alice's Private Signer &mdash; Empty Balance</strong>
        <svg id="aliceNetSvg" viewBox="0 0 320 155"></svg>
        <details>
          <summary>Inspect Alice's Private Key Parameters</summary>
          <div class="mono" id="aliceWeightsPreview">Not generated yet.</div>
        </details>
        <span class="label">Alice Genesis Address (A_Alice &mdash; Public 32B Lock)</span>
        <div class="mono" id="aliceAddrOut">Click "Generate Alice (Empty) &amp; Bob Wallets"</div>
        <span class="label">Alice Initial Session Salt (r_A,0 &mdash; Private)</span>
        <div class="mono" id="aliceSalt0Out">-</div>
      </div>
      <div>
        <strong>Bob's Private Signer &mdash; 150 Balance</strong>
        <svg id="bobNetSvg" viewBox="0 0 320 155"></svg>
        <details>
          <summary>Inspect Bob's Private Key Parameters</summary>
          <div class="mono" id="bobWeightsPreview">Not generated yet.</div>
        </details>
        <span class="label">Bob Genesis Address (A_Bob &mdash; Public 32B Lock)</span>
        <div class="mono" id="bobAddrOut">-</div>
        <span class="label">Bob Initial Session Salt (r_B,0 &mdash; Private)</span>
        <div class="mono" id="bobSalt0Out">-</div>
      </div>
    </div>
  </div>

  <!-- PANEL 2: UTXO LEDGER -->
  <div class="panel">
    <h2>2. Public-Balance Independent UTXO Ledger</h2>
    <p>Alice begins with <strong>0 UTXOs</strong>; her address <code>A_Alice</code> receives <code>utxo_1</code> (100 coins) only after Bob broadcasts <code>tnx_1</code>.</p>
    <table>
      <thead>
        <tr>
          <th>UTXO ID</th>
          <th>Lock Commitment (Public 32B)</th>
          <th>Owner Hint</th>
          <th>Amount</th>
          <th>State</th>
        </tr>
      </thead>
      <tbody id="utxoLedgerBody">
        <tr><td colspan="5">Initialize wallets to populate genesis UTXO (Bob: 150, Alice: 0).</td></tr>
      </tbody>
    </table>
  </div>

	<!-- PANEL 3: DYNAMIC MULTI-ROUND TRANSACTION FLOW -->
	<div class="panel">
	  <h2>3. Alice &amp; Bob Multi-Round Transaction Flow</h2>
	  <p>Enter any amount up to a wallet's spendable balance and send coins between <strong>Alice</strong>, <strong>Bob</strong>, or <strong>Merchant</strong>. Once a wallet's balance reaches <strong>0</strong>, its controls lock until you click <strong>Reset Simulation</strong>.</p>
	
	  <div class="grid-2">
		<div>
		  <h3>Bob's Outgoing Transfer &mdash; <span id="bobBalanceBadge" class="badge-ok">0 coins</span></h3>
		  <span class="label">Recipient Address</span>
		  <select id="bobRecipientSelect" disabled style="width:100%; padding:6px; background:var(--bg); color:var(--fg); border:1px solid var(--border); border-radius:4px; margin-top:4px;">
			<option value="ALICE">Alice (Active ZKP Lock)</option>
			<option value="MERCHANT">Merchant (External Sink Address)</option>
		  </select>
		  <span class="label">Amount to Send (Coins)</span>
		  <input type="number" id="bobSendAmount" min="1" max="150" value="100" disabled style="width:100%; box-sizing:border-box; padding:6px; background:var(--bg); color:var(--fg); border:1px solid var(--border); border-radius:4px; margin-top:4px;" />
		  <button id="btnBobSend" disabled>Sign &amp; Broadcast Bob Tx</button>
	
		  <span class="label">Latest Bob Tx Digest (x_n)</span>
		  <div class="mono" id="tx1DigestOut">-</div>
		  <span class="label">Blinded Signature: the_sign</span>
		  <div class="mono" id="tx1SignOut">-</div>
		  <span class="label">Verification Result</span>
		  <div class="mono" id="tx1StatusOut">-</div>
		</div>
	
		<div>
		  <h3>Alice's Outgoing Transfer &mdash; <span id="aliceBalanceBadge" class="badge-err">0 coins</span></h3>
		  <span class="label">Recipient Address</span>
		  <select id="aliceRecipientSelect" disabled style="width:100%; padding:6px; background:var(--bg); color:var(--fg); border:1px solid var(--border); border-radius:4px; margin-top:4px;">
			<option value="BOB">Bob (Active ZKP Lock)</option>
			<option value="MERCHANT">Merchant (External Sink Address)</option>
		  </select>
		  <span class="label">Amount to Send (Coins)</span>
		  <input type="number" id="aliceSendAmount" min="1" max="150" value="40" disabled style="width:100%; box-sizing:border-box; padding:6px; background:var(--bg); color:var(--fg); border:1px solid var(--border); border-radius:4px; margin-top:4px;" />
		  <button id="btnAliceClaim" disabled>Sign &amp; Broadcast Alice Tx</button>
	
		  <span class="label">Latest Alice Tx Digest (x_n)</span>
		  <div class="mono" id="tx2DigestOut">-</div>
		  <span class="label">Blinded Signature: the_sign</span>
		  <div class="mono" id="tx2SignOut">-</div>
		  <span class="label">Verification Result</span>
		  <div class="mono" id="tx2StatusOut">-</div>
		</div>
	  </div>
	
	  <h3 style="margin-top:18px;">Full Step-by-Step Protocol Log (Formula &rarr; Actual &rarr; Output &rarr; Scope)</h3>
	  <button id="btnClearProtocolLog" class="secondary" style="padding:4px 10px; font-size:12px;">Clear Log</button>
	  <div class="trace-box" id="protocolTraceLog">Waiting for wallet generation...</div>
	</div>
	
	<!-- PANEL 4: ADVERSARIAL ATTACK LAB -->
	<div class="panel">
	  <h2>4. Adversarial Lab: Jack's Attack Trace Log</h2>
	  <p>Active Unspent Target UTXO: <strong id="jackTargetBadge">None (Generate wallets first)</strong></p>
	  <button id="btnJackClone" class="danger" disabled>Attack 1: Jack Generates Fake Key &amp; Salt for Active Lock</button>
	  <button id="btnJackTamper" class="danger" disabled>Attack 2: Jack Hijacks Mempool Output Address</button>
	  <button id="btnClearJackLog" class="secondary" style="padding:4px 10px; font-size:12px;">Clear Jack Log</button>
	  <div class="trace-box" id="jackTraceLog">Generate wallets so an unspent UTXO is live on the DAG.</div>
	</div>

	<!-- PANEL 5: REFINED TAKEAWAYS & ENGINEERING NOTES -->
	<div class="panel">
	  <h2>5. Key Takeaways &amp; Engineering Notes</h2>
	  <ul>
		<li><strong>Zero Public Key Exposure &amp; One-Time Lock Rotation:</strong> Unspent UTXOs sit behind 32-byte SHA-256 locks (<code>L<sub>n</sub> = SHA256(C<sub>n</sub>)</code>) with zero exposed curve points; every change output rotates to a fresh session salt (<code>r<sub>n+1</sub></code>) so spent commitments are permanently burned.</li>
		<li><strong>Why Modular NNs Resist Surrogate Cloning:</strong> Wrapping neural activations modulo <code>251</code> removes smooth gradients, while user-defined network dimensions (custom layer depth and width), secret per-transaction salts (<code>r<sub>n</sub></code>), and output hashing (<code>the_sign</code>) conceal the model topology and prevent attackers from collecting clean <code>(input, output)</code> training pairs.</li>
		<li><strong>Engineering Trade-off &mdash; Inner Signer (NN vs. ECC):</strong> If your only goal is minimizing ZK gate count for a static random key, a hidden <code>secp256k1</code> scalar is cheaper to prove. Choosing a <strong>Modular Neural Network</strong> trades higher matrix-multiplication circuit cost for fault/noise tolerance, programmable anomaly guardrails inside the private key, and non-group post-quantum math.</li>
		<li><strong>Engineering Trade-off &mdash; ZKP Backend (ZK-STARK vs. 96B ECC):</strong> Pure hash-based <strong>ZK-STARKs</strong> remove all elliptic-curve assumptions (quantum-safe both at rest and in flight) but require ~840 B in this 4-query educational prototype (~15&ndash;45 KB at 128-bit production soundness, or ~30&ndash;45 B/tx when recursively batched). The <strong>96-Byte Standalone ECC</strong> mode (<code>C<sub>n</sub> [32B] || e [32B] || s [32B]</code>) keeps permanent zero-trust archival proofs compact at 96 bytes/tx (or ~64 B/tx with optional block/tree half-aggregation <code>S<sub>batch</sub></code>), relying on discrete-log hardness only during the brief mempool confirmation window.</li>
	  </ul>
	
	  <table>
		<thead>
		  <tr>
			<th>Proof Architecture</th>
			<th>Core Math</th>
			<th>Unspent Lock</th>
			<th>Wire &amp; Permanent On-Chain Proof</th>
			<th>Post-Quantum Security</th>
		  </tr>
		</thead>
		<tbody>
		  <tr>
			<td><strong>ZK-STARK (Prototype / Production)</strong></td>
			<td>F<sub>251</sub> polynomials &amp; SHA-256</td>
			<td><span class="badge-ok">32 bytes</span></td>
			<td><strong>~840 B</strong> (proto) / <strong>15&ndash;45 KB</strong> (prod)</td>
			<td><span class="badge-ok">Full</span> (at rest &amp; in flight)</td>
		  </tr>
		  <tr>
			<td><strong>Standalone Single-Scalar ECC</strong></td>
			<td>X-only secp256k1 Schnorr</td>
			<td><span class="badge-ok">32 bytes</span></td>
			<td><strong>96 bytes</strong> (independent DAG verify)</td>
			<td><span class="badge-ok">At rest</span> (mempool race only)</td>
		  </tr>
		  <tr>
			<td><strong>Block Half-Aggregated ECC (Optional)</strong></td>
			<td><code>(C<sub>i</sub>, R<sub>i</sub>)</code> + shared <code>S<sub>batch</sub></code></td>
			<td><span class="badge-ok">32 bytes</span></td>
			<td><strong>64.03 bytes/tx</strong> (1,000-tx batch)</td>
			<td><span class="badge-ok">At rest</span> (mempool race only)</td>
		  </tr>
		</tbody>
	  </table>
	</div>
	
	<!-- PANEL 6: RELATED WORK & ACADEMIC REFERENCES (DIRECT URLS) -->
	<div class="panel">
	  <h2>6. Related Work &amp; Academic References</h2>
	  <p>No mainstream production blockchain uses a neural network directly as its native transaction signature scheme today; existing networks rely on elliptic curves or standardized lattice/hash signatures, while active research explores retrofitting post-quantum locks onto Bitcoin and securing neural authentication:</p>
	  <ul>
		<li>
			<a href="https://github.com/EspressoSystems/PQSB" target="_blank" rel="noopener noreferrer">Practical Quantum Safe Bitcoin (PQSB) &mdash; GitHub Repository</a>
			&amp;
			<a href="https://github.com/EspressoSystems/PQSB/blob/main/Paper/introspection-pqsb.pdf" target="_blank" rel="noopener noreferrer">Introspection Signatures Paper (Espresso Systems, Dec 2026)</a>
			<br>
			Protects unspent Bitcoin UTXOs behind 160-bit hash commitments locking one-time secret tables so transactions relay under existing Bitcoin Script rules (trading randomized nonce-search signing and 80&ndash;91 bit SegWit in-flight security for zero-fork compatibility, whereas <strong>ZK-BitLock</strong> hides reusable keys behind a native ZKP layer with deterministic single-step signing).
		</li>
		<li><a href="https://arxiv.org/abs/2507.20676" target="_blank" rel="noopener noreferrer">A Novel Post-Quantum Secure Digital Signature Scheme Based on Neural Network (arXiv:2507.20676)</a> &mdash; Combines binary-weighted neural networks with multivariate polynomials and recurrent random vectors to construct post-quantum signatures.</li>
		<li><a href="https://arxiv.org/abs/2003.08433" target="_blank" rel="noopener noreferrer">Neural Fuzzy Extractors (arXiv:2003.08433)</a> &amp; <a href="https://www.preprints.org/manuscript/202609.2701" target="_blank" rel="noopener noreferrer">Template-Free Biometric Cryptosystems for Blockchain (Preprints.org)</a> &mdash; Pair neural classifiers with error-correcting helpers so noisy inputs deterministically reconstruct consistent blockchain wallet keys.</li>
		<li><a href="https://sacworkshop.org/SAC25/slides/Shamir.pdf" target="_blank" rel="noopener noreferrer">Deep Neural Cryptography (Aviad Shamir, SAC 2025)</a> &mdash; Evaluates neural networks processing secret key inputs alongside public data, demonstrating why smooth activation functions leak parameters to surrogate extraction.</li>
		<li><a href="https://inria.hal.science/hal-02331327/document" target="_blank" rel="noopener noreferrer">The Blockchain Random Neural Network (INRIA HAL)</a> &mdash; Explores decentralized node validation of user credentials against stored neural network weights for IoT access control.</li>
	  </ul>
	</div>

  <!-- PANEL 7: ACKNOWLEDGMENTS -->
  <div class="panel">
    <h3>Acknowledgments</h3>
    <p>Special thanks to <strong>Gemini</strong> (by Google), for its collaborative assistance in formalizing the modular neural network signature architecture, implementing the dual ZK-STARK and Standalone Single-Scalar ECC zero-knowledge verifiers, and building this interactive simulator for the <strong>Deep Inside</strong> workshop series.</p>
  </div>

  <!-- SCRIPTS (LOAD LIBRARIES BEFORE MAIN CONTROLLER) -->
  <script src="zk_bitlock_signatures_nn.js"></script>
  <script src="zk_bitlock_signatures_ecc.js"></script>
  <script src="zk_bitlock_verifier_stark.js"></script>
  <script src="zk_bitlock_verifier_pedersen.js"></script>
  <script src="zk_bitlock.js"></script>

  <!--#INCLUDE virtual="/inc_footer.asp"-->
