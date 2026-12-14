const statusText = document.querySelector("p");
function update() {
  chrome.runtime.sendMessage(
    { action: "status" },
    (s) => (statusText.textContent = s),
  );
}
document.querySelector("#link").onclick = () =>
  chrome.runtime.sendMessage(
    { action: "link", code: document.querySelector("input").value.trim() },
    update,
  );
document.querySelector("#leave").onclick = () =>
  chrome.runtime.sendMessage({ action: "leave" }, update);
update();
setInterval(update, 700);
