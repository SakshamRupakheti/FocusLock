const statusText = document.querySelector("p");
const input = document.querySelector("input");
const link = document.querySelector("#link");
const leave = document.querySelector("#leave");
function update() {
  chrome.runtime.sendMessage({ action: "status" }, (s) => {
    statusText.textContent = s;
    const linked = s.startsWith("Connected") || s.startsWith("Connecting");
    link.hidden = input.hidden = linked;
    leave.hidden =
      !linked && !s.includes("Filtering") && !s.includes("failed. Disconnect");
    if (linked) input.value = "";
  });
}
link.onclick = () => {
  const code = input.value.trim();
  if (!/^[-_a-zA-Z0-9]{43}$/.test(code)) {
    input.setCustomValidity("Paste the complete 43-character dashboard code.");
    input.reportValidity();
    return;
  }
  input.value = "";
  chrome.runtime.sendMessage({ action: "link", code }, update);
};
input.oninput = () => input.setCustomValidity("");
document.querySelector("#leave").onclick = () =>
  chrome.runtime.sendMessage({ action: "leave" }, update);
update();
setInterval(update, 700);
