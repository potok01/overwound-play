// The download bar (Trunk calls this as it fetches and starts the game).
export default function () {
  const bar = document.querySelector("#bar div"), stage = document.getElementById("stage");
  return {
    onStart() {},
    onProgress({ current, total }) {
      const mb = (n) => (n / 1048576).toFixed(0);
      // (a compressed download only says its compressed size)
      if (total && current <= total) {
        bar.style.width = `${(100 * current) / total}%`;
        stage.textContent = `Downloading… ${mb(current)} of ${mb(total)} MB`;
      } else {
        bar.style.width = "100%";
        stage.textContent = `Downloading… ${mb(current)} MB`;
      }
    },
    onComplete() { stage.textContent = "Starting…"; },
    onSuccess() {
      // (its first room is still being painted: the game says when there's something to look at)
      window.gameReady = () => { window.gameReady = undefined; document.getElementById("loading").remove(); };
      setTimeout(() => window.gameReady?.(), 60000);
    },
    onFailure(error) { window.trouble("The game couldn't start", String(error?.message ?? error)); },
  };
}
