// Put JSON into an inert <script type="application/json" id="..."> block of a built page.
export function injectJsonBlock(html, id, value) {
  const re = new RegExp(`(<script type="application/json" id="${id}">)[\\s\\S]*?(</script>)`);
  if (!re.test(html)) return null;
  const json = JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .split(String.fromCharCode(0x2028)).join("")
    .split(String.fromCharCode(0x2029)).join("");
  return html.replace(re, (_, a, b) => `${a}${json}${b}`);
}
