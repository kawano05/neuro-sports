<script>
  // はじめの画面。野球とボッチャが順に光り、スイッチ（かタップ）で選ぶと、すぐ始まる。
  import { rb } from "../lib/text.js";
  import { scanGroup } from "../lib/scan.js";
  import GameIcon from "./GameIcon.svelte";

  let { gear, onChoose } = $props();
</script>

<main class="home">
  <div class="gear">{@render gear()}</div>
  <h1>ひとおし スポーツ</h1>
  <div class="games" use:scanGroup>
    <button type="button" onclick={() => onChoose("baseball")}><GameIcon game="baseball" />{@html rb("野球[やきゅう]")}</button>
    <button type="button" onclick={() => onChoose("boccia")}><GameIcon game="boccia" />{@html rb("ボッチャ")}</button>
  </div>
</main>

<style>
  .home {
    min-height: 100vh;
    min-height: 100dvh;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 36px;
    padding: 72px 24px;
  }
  .gear {
    position: absolute;
    top: 12px;
    right: 12px;
  }
  h1 {
    margin: 0;
    font-size: clamp(2rem, 6vw, 3.2rem);
    font-weight: 900;
    letter-spacing: 0.04em;
    text-align: center;
  }
  .games {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 300px));
    gap: 32px;
  }
  .games button {
    display: grid;
    justify-items: center;
    gap: 8px;
    padding: 24px 16px 14px;
    background: var(--paper);
    border: 2px solid var(--edge);
    border-radius: 20px;
    font-size: clamp(1.4rem, 4.5vw, 2.2rem);
    font-weight: 900;
    cursor: pointer;
    touch-action: manipulation;
  }
  .games :global(svg) {
    width: min(180px, 100%);
  }
</style>
