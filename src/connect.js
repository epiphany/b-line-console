const q = new URLSearchParams(location.search);
const input = document.getElementById("url");
const problem = document.getElementById("problem");
input.value = q.get("url") || "";
if (q.get("problem")) problem.textContent = "Could not connect: " + q.get("problem");
document.getElementById("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!(await window.blineConsole.connect(input.value.trim()))) problem.textContent = "Enter an address that starts with http:// or https://";
});
