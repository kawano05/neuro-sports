<script>
  // 支援者の設定。遊びの決まり（速さ・当たる広さなど）はホストだけが変えられ、
  // 全員に同じに効く（試合の途中でも、すぐ効く）。音と光るボタンは、この端末だけ。
  // 開いているあいだは、スイッチの入力を受けない（キーボードで普通に操作するため）。
  //
  // 書き方（2026-12-20 に作り直した）:
  // - 支援者が読む画面なので、ふりがなを付けない普通の書き方にする（試合の画面は今のまま）。
  // - 名前と選ぶものだけで分かるようにする。説明の文や「はじめ」の印は足さない（見れば分かることを重ねない）。
  //   選ぶものの（ ）は、言葉だけでは分からないときだけ（みんなで＝アウトなし、押す回数で何が決まるか）。
  // - 並びは、遅い → 速い、なし → ありにそろえる。
  // - タブを切りかえてもタブが動かないように、パネルは上にそろえる（中央だと高さでずれていた）。
  import { untrack } from "svelte";
  import { session, prefs, updatePrefs } from "../lib/app.js";

  let { onClose } = $props();

  const state = $derived($session.state);
  const isHost = $derived($session.mode === "host" || $session.mode === "solo");
  // タブ: 野球・ボッチャ・この端末（ホスト）。ゲストは この端末 だけ。
  // 以前は、いま部屋で選んでいる遊びの設定しか出ず、ボッチャの設定が見つからなかった。
  const TABS = [
    ["baseball", "野球"],
    ["boccia", "ボッチャ"],
    ["device", "この端末"],
  ];
  let tab = $state(
    untrack(() => ($session.mode === "host" || $session.mode === "solo" ? $session.state?.game || "baseball" : "device"))
  );

  const OFF_ON = [
    [false, "なし"],
    [true, "あり"],
  ];

  /** 遊びの決まり（state.settings[game][key]）。sub は、上の項目しだいで出る項目（字下げする）。 */
  const GAME_SECTIONS = {
    baseball: [
      {
        title: "むずかしさ",
        items: [
          { key: "speed", label: "円盤の速さ", options: [["slowest", "とても遅い"], ["slower", "遅い"], ["slow", "やや遅い"], ["normal", "ふつう"], ["fast", "速い"]] },
          { key: "width", label: "当たる広さ", options: [["narrow", "せまい"], ["normal", "ふつう"], ["wide", "ひろい"], ["always", "いつでも"]] },
          { key: "cue", label: "タイミングの合図音", options: OFF_ON },
        ],
      },
      {
        title: "試合の進め方",
        items: [
          { key: "format", label: "試合の形", options: [["atbats", "打席制"], ["innings", "イニング制"], ["together", "みんなで（アウトなし）"]] },
          { key: "innings", label: "何回まで", sub: true, options: [[1, "1回"], [2, "2回"], [3, "3回"]], when: (set) => set.format === "innings" },
          { key: "atBats", label: "1人の打席数", sub: true, options: [[1, "1"], [2, "2"], [3, "3"], [5, "5"], [0, "ずっと"]], when: (set) => set.format !== "innings" },
          { key: "rotate", label: "打つ人の交代", options: [["auto", "打ったら次の人"], ["manual", "支援者が決める"]] },
        ],
      },
    ],
    boccia: [
      {
        title: "むずかしさ",
        items: [
          { key: "speed", label: "ランプの速さ", options: [["slow", "遅い"], ["normal", "ふつう"], ["fast", "速い"]] },
          { key: "presses", label: "押す回数", options: [[1, "1回（向き）"], [2, "2回（向きと強さ）"]] },
          { key: "guide", label: "届く所の線", options: OFF_ON },
          { key: "cue", label: "タイミングの合図音", options: OFF_ON },
        ],
      },
      {
        title: "試合の進め方",
        items: [{ key: "balls", label: "1チームの玉", options: [[1, "1"], [2, "2"], [3, "3"], [6, "6"]] }],
      },
    ],
  };

  /** この端末の好み（prefs[key]）。 */
  const DEVICE_SECTIONS = [
    {
      title: "音",
      items: [
        { key: "volume", label: "音の大きさ", options: [["small", "小さめ"], ["mid", "ふつう"], ["large", "大きめ"]] },
        { key: "speech", label: "試合の読み上げ", options: OFF_ON },
      ],
    },
    {
      title: "光るボタン",
      items: [
        { key: "scanFeedback", label: "光が移ったとき", options: [["none", "なし"], ["tick", "小さな音"], ["speak", "ことばを読む"]] },
        { key: "scanMs", label: "光が移る速さ", options: [[3200, "とても遅い"], [2400, "遅い"], [1600, "ふつう"], [1200, "速い"]] },
      ],
    },
  ];

  const gameValue = (game, key) => state.settings[game][key];

  let dialog;
  $effect(() => {
    dialog?.querySelector("button")?.focus();
  });
</script>

{#snippet choices(item, current, choose)}
  <div class="item" class:sub={item.sub} role="group" aria-label={item.label}>
    <p class="label">{item.label}</p>
    <div class="seg">
      {#each item.options as [value, text]}
        <button type="button" class="opt" class:on={current === value} aria-pressed={current === value} onclick={() => choose(value)}>
          {text}
        </button>
      {/each}
    </div>
  </div>
{/snippet}

<div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && onClose()}>
  <div class="panel" role="dialog" aria-modal="true" aria-label="設定" bind:this={dialog}>
    <div class="top">
      <header>
        <h2>設定</h2>
        <button class="btn small" type="button" onclick={onClose}>閉じる</button>
      </header>

      {#if isHost && state}
        <div class="tabs" role="tablist">
          {#each TABS as [id, label]}
            <button type="button" role="tab" class="tab" class:on={tab === id} aria-selected={tab === id} onclick={() => (tab = id)}>
              {label}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    {#if isHost && state && tab !== "device"}
      {@const game = tab}
      <p class="scope">部屋の全員に効きます</p>
      {#each GAME_SECTIONS[game] as section}
        <section>
          <h3>{section.title}</h3>
          {#each section.items.filter((item) => !item.when || item.when(state.settings[game])) as item (item.key)}
            {@render choices(item, gameValue(game, item.key), (value) => session.act({ type: "settings", game, key: item.key, value }))}
          {/each}
        </section>
      {/each}
    {:else}
      {#each DEVICE_SECTIONS as section}
        <section>
          <h3>{section.title}</h3>
          {#each section.items as item (item.key)}
            {@render choices(item, $prefs[item.key], (value) => updatePrefs({ [item.key]: value }))}
          {/each}
        </section>
      {/each}
    {/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(26, 26, 26, 0.45);
    display: grid;
    justify-items: center;
    align-items: start;
    padding: max(16px, 4vh) 16px 16px;
    z-index: 50;
  }
  .panel {
    width: min(640px, 100%);
    max-height: calc(100vh - 32px - 4vh);
    max-height: calc(100dvh - 32px - 4vh);
    overflow: auto;
    background: var(--paper);
    border-radius: 16px;
    padding: 16px 20px 22px;
    display: grid;
    gap: 12px;
    align-content: start;
  }
  /* 中がスクロールしても（iPad の横向きなど）、「閉じる」とタブが見えたままになるように上に残す。
     top をパネルの上の余白ぶん負にして、余白のすき間から下の文字がのぞかないようにする。 */
  .top {
    position: sticky;
    top: -16px;
    z-index: 2;
    margin: -16px -20px 0;
    padding: 16px 20px 4px;
    background: var(--paper);
    display: grid;
    gap: 12px;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    margin: 0;
    font-size: 1.4rem;
    font-weight: 900;
  }
  /* 閉じるも、選ぶボタンと同じ 48px の高さにして押しやすく。 */
  header .btn {
    min-height: 48px;
    padding-inline: 16px;
  }
  /* 線は「いま選んでいるタブ」の下線だけ。まとまりは線ではなく、見出しと余白で見せる。 */
  .tabs {
    display: flex;
    gap: 4px;
  }
  .tab {
    min-height: 48px;
    padding: 4px 16px 2px;
    background: none;
    border: 0;
    border-bottom: 3px solid transparent;
    font-weight: 800;
    font-size: 1.1rem;
    color: var(--ink-soft);
    cursor: pointer;
  }
  .tab.on {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }
  .tab:focus-visible {
    outline: 3px solid var(--blue);
    outline-offset: -3px;
  }
  .scope {
    margin: 0 0 6px;
    font-weight: 700;
    color: var(--ink-soft);
  }
  /* 余白は 8（項目名と選ぶもの）・20（項目どうし）・28（まとまりどうし）。 */
  section {
    display: grid;
  }
  section + section {
    margin-top: 16px;
  }
  h3 {
    margin: 0 0 12px;
    font-size: 1.12rem;
    font-weight: 800;
    color: var(--ink);
  }
  .item {
    display: grid;
    gap: 8px;
  }
  .item + .item {
    margin-top: 20px;
  }
  /* 上の項目しだいで出る項目（「試合の形」の下の「1人の打席数」など）は、近づけて少し字下げ。 */
  .item.sub {
    margin-top: 12px;
    margin-left: 16px;
  }
  .label {
    margin: 0;
    font-weight: 600;
    font-size: 1rem;
    color: var(--ink-soft);
  }
  .seg {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .opt {
    min-height: 48px;
    min-width: 5.5em;
    padding: 6px 14px;
    /* 白地とのコントラストが 3:1 になる、いちばん薄い色（--rule-strong だと 2.2:1 で、押せる所が見えにくい）。 */
    border: 1px solid #9a8b6c;
    border-radius: 10px;
    background: var(--paper);
    font-weight: 600;
    font-size: 1rem;
    cursor: pointer;
  }
  .opt.on {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--paper);
    font-weight: 700;
  }
</style>
