<script>
  // 遊びのおわり。結果と、「もういちど」「おわる」（順に光り、スイッチで選ぶ）。
  import { scanGroup } from "../lib/scan.js";

  let { title, children, onAgain, onBack } = $props();
</script>

<div class="card">
  <p class="title">{title}</p>
  {@render children?.()}
  <div class="actions" use:scanGroup>
    <button class="btn primary big" type="button" onclick={onAgain}>もういちど</button>
    <button class="btn big" type="button" onclick={onBack}>おわる</button>
  </div>
</div>

<style>
  .card {
    position: absolute;
    left: 50%;
    bottom: 20px;
    transform: translateX(-50%);
    width: max-content;
    max-width: calc(100% - 24px);
    padding: 20px 28px;
    border-radius: 16px;
    background: var(--paper);
    /* 横に入るなら1行にして、盤の玉を隠さない。 */
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 14px 40px;
  }
  .title {
    margin: 0;
    font-size: clamp(1.8rem, 6vmin, 3rem);
    font-weight: 900;
  }
  .actions {
    display: flex;
    gap: 28px;
    flex-wrap: wrap;
    justify-content: center;
  }
</style>
