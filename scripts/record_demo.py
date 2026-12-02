import http.client
import os
import subprocess
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "artifacts" / "video"
OUT_DIR.mkdir(parents=True, exist_ok=True)
PORT = int(os.environ.get("DEMO_PORT", "4171"))
BASE_URL = f"http://127.0.0.1:{PORT}"


def wait_for_server(timeout_s: float = 20.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            conn = http.client.HTTPConnection("127.0.0.1", PORT, timeout=2)
            conn.request("GET", "/api/health")
            resp = conn.getresponse()
            conn.close()
            if resp.status == 200:
                return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError("Demo server did not become ready in time")


def main() -> None:
    use_live = "--live" in sys.argv or os.environ.get("VKX_MARKETS_DEMO_MODE", "true").lower() == "false"
    server_args = ["node", "--import", "tsx", "src/server.ts"]
    if not use_live:
        server_args.append("--demo")

    env = {**os.environ, "PORT": str(PORT), "VKX_MARKETS_DEMO_MODE": "false" if use_live else "true"}
    proc = subprocess.Popen(
        server_args,
        cwd=str(ROOT),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    console_errors = []
    prefix = "live_" if use_live else ""
    try:
        wait_for_server()
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--no-proxy-server"])
            context = browser.new_context(
                viewport={"width": 1920, "height": 1080},
                record_video_dir=str(OUT_DIR),
                record_video_size={"width": 1920, "height": 1080},
            )
            page = context.new_page()
            page.on("pageerror", lambda err: console_errors.append(str(err)))
            page.goto(BASE_URL, wait_until="networkidle")
            page.wait_for_selector("tr.token-row", timeout=25000)
            page.wait_for_timeout(12000)
            page.screenshot(path=str(OUT_DIR / f"{prefix}01_all_markets.png"))

            page.click('button[data-cat="new"]')
            page.wait_for_timeout(14000)
            page.screenshot(path=str(OUT_DIR / f"{prefix}02_new_pools.png"))

            page.click('button[data-cat="trending"]')
            page.wait_for_timeout(14000)
            page.screenshot(path=str(OUT_DIR / f"{prefix}03_trending_pools.png"))

            # Inspect JUP real mint address against CoinGecko + Solana Mainnet RPC
            page.click('button[data-cat="all"]')
            page.wait_for_timeout(1500)
            page.fill("#searchInput", "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN")
            page.click("#searchBtn")
            page.wait_for_timeout(15000)
            page.screenshot(path=str(OUT_DIR / f"{prefix}04_mint_inspect_jup.png"))

            page.click('button[data-cat="volume"]')
            page.fill("#searchInput", "")
            page.click("#searchBtn")
            page.wait_for_timeout(14000)
            page.click("#connectWalletBtn")
            page.wait_for_timeout(11000)
            page.screenshot(path=str(OUT_DIR / f"{prefix}05_wallet_status.png"))

            video = page.video
            context.close()
            browser.close()
            if video:
                target = OUT_DIR / "vkx-solana-markets-demo.webm"
                if target.exists():
                    target.unlink()
                Path(video.path()).rename(target)
                print(f"Saved video: {target} (live={use_live})")
        if console_errors:
            raise RuntimeError(f"Page errors detected: {console_errors}")
        print("Playwright recording completed cleanly.")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == "__main__":
    main()
