const $ = selector => document.querySelector(selector);
const tabs = [...document.querySelectorAll("nav button")];
const count = n => n.toLocaleString("fa-IR");
const notice = text => { $("#notice").textContent = text; };
const element = (tag, text, className = "") => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
};
let tab = "main", limit = 24, jobs = { main: [], resized: [] }, busy = false;
const endpoint = (id, kind) => "api/" + id + "/" + kind;
async function request(url, method = "GET", body) {
  const response = await fetch(url, { method, headers: { "X-Requested-With": "poster-panel" }, body });
  if (response.status === 401) location.reload();
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "ارتباط با پنل برقرار نشد.");
  return data;
}
function draw() {
  const folders = { ...jobs, done: jobs.resized.filter(item => item.status === "published") };
  for (const button of tabs) {
    const key = button.dataset.tab;
    button.setAttribute("aria-pressed", String(key === tab));
    button.querySelector("span").textContent = count(folders[key].length);
  }
  const term = $("#search").value.toLowerCase().trim();
  const items = folders[tab].filter(item =>
    [item.title, item.id, item.eventId, item.city, item.externalId].join(" ").toLowerCase().includes(term));
  const nodes = items.slice(0, limit).map(item => {
    const card = element("article", "");
    const resized = tab === "resized" && item.status === "published";
    const photo = element("a", "", "photo");
    photo.href = endpoint(item.id, resized ? "resized" : "original");
    photo.target = "_blank";
    photo.rel = "noopener";
    const img = new Image();
    img.alt = item.title;
    img.loading = "lazy";
    img.src = resized ? photo.href : endpoint(item.id, "thumb");
    photo.append(img);
    const actions = element("div", "", "row");
    const download = element("a", resized ? "دریافت کاور" : "دریافت اصل", "button");
    download.href = photo.href + "?download";
    actions.append(download);
    if (tab === "main") {
      const edit = element("button", "ساخت کاور", "accent");
      edit.onclick = () => openEditor(item).catch(error => notice(error.message));
      actions.append(edit);
    } else {
      const status = { published: "منتشر شده", pending: "در انتظار انتشار", conflict: "تغییر پوستر یا کاور" };
      card.append(element("small", status[item.status], item.status));
      if (item.changed) card.append(element("p", "پوستر اصلی عوض شده است. کاور قبلی را در مدیریت رویداد بررسی کنید."));
      if (item.status === "pending" || item.canRetry) {
        const retry = element("button", "ارسال مجدد");
        retry.onclick = () => processFiles([{ id: item.id }]);
        actions.append(retry);
      }
    }
    card.append(photo, element("h3", item.title), element("p", [item.city, item.date].filter(Boolean).join(" · ")),
      element("bdi", item.id), actions);
    return card;
  });
  if (!nodes.length) nodes.push(element("p", term ? "پوستری پیدا نشد." : "این پوشه خالی است."));
  $("#grid").replaceChildren(...nodes);
  $("#more").hidden = limit >= items.length;
}
async function reload(message = "") {
  $("#reload").disabled = true;
  notice("در حال دریافت پوسترها…");
  try {
    jobs = await request("api/jobs");
    draw();
    notice([message, jobs.offline && "استیج در دسترس نیست. فقط بایگانی نمایش داده می‌شود."].filter(Boolean).join("\n"));
  } catch (error) { notice([message, error.message].filter(Boolean).join("\n")); }
  finally { $("#reload").disabled = false; }
}
async function processFiles(files) {
  if (busy || !files.length) return;
  busy = $("#upload").disabled = $("#publish").disabled = true;
  const errors = [];
  let published = 0, pending = 0;
  for (const file of files) {
    notice("در حال انتشار " + count(published + pending + errors.length + 1) + " از " + count(files.length));
    try {
      const id = file.id || /^([a-f0-9]{24})\.(?:webp|jpe?g|png)$/i.exec(file.name)?.[1].toLowerCase();
      if (!id) throw new Error("نام فایل باید شناسهٔ پوستر باشد.");
      if (file.size > 5 * 1024 * 1024) throw new Error("حداکثر حجم ۵ مگابایت است.");
      const result = file.id ? await request(endpoint(id, "retry"), "POST") : await request(endpoint(id, "resized"), "PUT", file);
      if (result.status === "published") published++;
      else pending++;
    } catch (error) { errors.push((file.name || file.id) + " — " + error.message); }
  }
  if (published || pending) { tab = "resized"; $("#search").value = ""; limit = 24; }
  await reload([count(published) + " کاور منتشر شد.", pending && count(pending) + " کاور در انتظار انتشار.", ...errors].filter(Boolean).join("\n"));
  busy = $("#upload").disabled = $("#publish").disabled = false;
  $("#notice").scrollIntoView({ block: "center" });
}
for (const button of tabs) button.onclick = () => { tab = button.dataset.tab; limit = 24; draw(); };
$("#search").oninput = () => { limit = 24; draw(); };
$("#reload").onclick = () => reload();
$("#more").onclick = () => { limit += 24; draw(); };
$("#upload").onclick = () => $("#files").click();
$("#files").onchange = event => { processFiles([...event.target.files]); event.target.value = ""; };
for (const button of document.querySelectorAll(".close")) button.onclick = () => button.closest("dialog").close();
$("#tools").onclick = () => { $("#copied").textContent = ""; $("#codex").showModal(); };
$("#codex").onclose = () => { $("#key").value = ""; $("#key").type = "password"; $("#keyarea").hidden = true; };
$("#token").onclick = async () => {
  try {
    const { token } = await request("api/token", "POST");
    if (!$("#codex").open) return;
    $("#key").value = token;
    $("#keyarea").hidden = false;
    $("#copied").textContent = "کلید آماده است. آن را محرمانه نگه دارید.";
  } catch (error) { $("#copied").textContent = error.message; }
};
$("#copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("#key").value);
    $("#copied").textContent = "کلید موقت کپی شد.";
  } catch {
    $("#key").type = "text";
    $("#key").select();
    $("#copied").textContent = "کلید انتخاب‌شده را کپی کنید.";
  }
};
const canvas = $("canvas");
const editor = $("#editor");
async function openEditor(item) {
  const image = new Image();
  image.src = endpoint(item.id, "original");
  await image.decode();
  $("#subject").textContent = item.title;
  const zoom = $("#zoom"), x = $("#x"), y = $("#y");
  zoom.value = "100";
  x.value = y.value = "50";
  function render() {
    const scale = Math.max(canvas.width / image.width, canvas.height / image.height) * Number(zoom.value) / 100;
    const width = image.width * scale, height = image.height * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, (canvas.width - width) * Number(x.value) / 100, (canvas.height - height) * Number(y.value) / 100, width, height);
  }
  zoom.oninput = x.oninput = y.oninput = render;
  render();
  $("#publish").onclick = () => {
    canvas.toBlob(blob => {
      editor.close();
      if (!blob) return notice("ساخت کاور ممکن نشد.");
      processFiles([new File([blob], item.id + ".jpg", { type: blob.type })]);
    }, "image/jpeg", 0.93);
  };
  editor.showModal();
}
reload();
