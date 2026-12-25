export const shell = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>@standardletter/react</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; height: 100vh; display: grid; grid-template: auto 1fr / 15rem 1fr; font: 14px/1.4 system-ui, sans-serif; color: #18181b; }
  nav { grid-row: 1 / 3; border-right: 1px solid #e4e4e7; padding: 1rem .5rem; overflow: auto; }
  nav a { display: block; padding: .4rem .6rem; border-radius: 6px; color: inherit; text-decoration: none; overflow-wrap: anywhere; }
  nav a:hover { background: #f4f4f5; }
  nav a[aria-current] { background: #e8eefb; color: #1d4fb4; }
  header { display: flex; gap: 1.25rem; align-items: center; padding: .75rem 1rem; border-bottom: 1px solid #e4e4e7; }
  label { display: flex; gap: .4rem; align-items: center; }
  output { margin-left: auto; font-variant-numeric: tabular-nums; }
  iframe { width: 100%; height: 100%; border: 0; }
  pre { margin: 0; padding: 1.5rem; white-space: pre-wrap; color: #b91c1c; font: 13px/1.6 ui-monospace, monospace; overflow: auto; }
  [hidden] { display: none; }
</style>
<nav aria-label="Letters"></nav>
<header>
  <label><input type="checkbox" id="guides" checked> Guides</label>
  <label>Addresses <select id="envelope"><option value="window">On page one, behind windows</option><option value="closed">On the envelope or a cover page</option></select></label>
  <label><input type="checkbox" id="certified"> Certified</label>
  <output></output>
</header>
<main><iframe title="Letter PDF" hidden></iframe><pre role="alert" hidden></pre></main>
<script type="module">
  const nav = document.querySelector("nav"), frame = document.querySelector("iframe");
  const alert = document.querySelector("pre"), output = document.querySelector("output");
  const guides = document.querySelector("#guides"), certified = document.querySelector("#certified"), envelope = document.querySelector("#envelope");
  let latest = 0, shown;
  const refresh = async () => {
    const turn = ++latest;
    certified.disabled = envelope.value === "closed";
    const letters = await (await fetch("/letters")).json();
    const current = decodeURIComponent(location.hash.slice(1)) || letters[0];
    const query = new URLSearchParams({ letter: current ?? "", guides: guides.checked, certified: certified.checked, envelope: envelope.value });
    const response = await fetch("/pdf?" + query);
    const body = response.ok ? await response.blob() : await response.text();
    if (turn !== latest) return;
    nav.replaceChildren(...letters.map((name) => {
      const link = Object.assign(document.createElement("a"), { href: "#" + encodeURIComponent(name), textContent: name });
      if (name === current) link.setAttribute("aria-current", "page");
      return link;
    }));
    frame.hidden = !response.ok;
    alert.hidden = response.ok;
    if (!response.ok) { alert.textContent = body; output.textContent = ""; return; }
    const pages = Number(response.headers.get("x-pages"));
    output.textContent = pages + (pages === 1 ? " page" : " pages");
    if (shown) URL.revokeObjectURL(shown);
    shown = URL.createObjectURL(body);
    frame.src = shown + "#toolbar=0&navpanes=0&view=FitH";
  };
  guides.onchange = certified.onchange = envelope.onchange = window.onhashchange = refresh;
  const events = new EventSource("/changes");
  events.onmessage = refresh;
  events.onopen = refresh;
</script>
</html>`;
