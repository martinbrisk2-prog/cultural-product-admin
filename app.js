const defaultCategories = ["文具", "香氛", "饰品", "摆件", "礼盒"];
const statuses = ["在售", "下架", "待审核"];
const storageKey = "commerce-product-admin-prototype-v5";
const channelName = "commerce-product-admin-sync";
const snapshotPrefix = "#products=";
const apiStoreUrl = "/api/store";
const publicBaseUrl = "https://chains-ingredients-considerations-configuring.trycloudflare.com";

const defaultProducts = [
  { id: 1, name: "苏绣花窗便签本", sku: "SKU-WJ-1001", category: "文具", purchasePrice: 18, salePrice: 39, stock: 126, status: "在售", updated: "05-17 09:42", tags: "苏绣,笔记", image: "" },
  { id: 2, name: "山海纹样金属徽章", sku: "SKU-SP-2108", category: "饰品", purchasePrice: 26, salePrice: 59, stock: 18, status: "在售", updated: "05-16 18:30", tags: "徽章,山海经", image: "" },
  { id: 3, name: "月下桂影香氛片", sku: "SKU-XF-0312", category: "香氛", purchasePrice: 21, salePrice: 49, stock: 0, status: "下架", updated: "05-15 13:06", tags: "香氛,礼品", image: "" },
  { id: 4, name: "青瓷釉色桌面摆件", sku: "SKU-BJ-4470", category: "摆件", purchasePrice: 82, salePrice: 168, stock: 42, status: "待审核", updated: "05-15 10:22", tags: "青瓷,桌面", image: "" },
  { id: 5, name: "四季花笺礼盒", sku: "SKU-LH-9066", category: "礼盒", purchasePrice: 96, salePrice: 199, stock: 73, status: "在售", updated: "05-14 16:51", tags: "礼盒,节庆", image: "" },
  { id: 6, name: "榫卯结构书签套装", sku: "SKU-WJ-3325", category: "文具", purchasePrice: 31, salePrice: 69, stock: 15, status: "在售", updated: "05-14 11:17", tags: "书签,榫卯", image: "" },
  { id: 7, name: "敦煌流金耳夹", sku: "SKU-SP-5209", category: "饰品", purchasePrice: 58, salePrice: 129, stock: 36, status: "下架", updated: "05-13 20:05", tags: "敦煌,配饰", image: "" },
  { id: 8, name: "雨巷乌篷船扩香石", sku: "SKU-XF-7244", category: "香氛", purchasePrice: 39, salePrice: 89, stock: 9, status: "在售", updated: "05-13 14:38", tags: "城市礼物,香氛", image: "" }
];

let store = loadInitialStore();
let products = store.products;
let categories = store.categories;
let version = store.version;
const dirtyProducts = new Set();
let channel;
let remoteMode = false;

const state = {
  keyword: "",
  category: "all",
  status: "all",
  stock: "all",
  selected: new Set(),
  sortKey: "",
  sortDirection: "asc"
};

const elements = {
  totalCount: document.querySelector("#totalCount"),
  activeCount: document.querySelector("#activeCount"),
  lowStockCount: document.querySelector("#lowStockCount"),
  soldOutCount: document.querySelector("#soldOutCount"),
  keywordInput: document.querySelector("#keywordInput"),
  categoryFilter: document.querySelector("#categoryFilter"),
  statusFilter: document.querySelector("#statusFilter"),
  stockFilter: document.querySelector("#stockFilter"),
  productRows: document.querySelector("#productRows"),
  emptyState: document.querySelector("#emptyState"),
  selectedCount: document.querySelector("#selectedCount"),
  selectionHint: document.querySelector("#selectionHint"),
  selectAll: document.querySelector("#selectAll"),
  toast: document.querySelector("#toast"),
  createProduct: document.querySelector("#createProduct"),
  exportData: document.querySelector("#exportData"),
  copyShareUrl: document.querySelector("#copyShareUrl"),
  saveChanges: document.querySelector("#saveChanges"),
  categorySettings: document.querySelector("#categorySettings"),
  categoryModal: document.querySelector("#categoryModal"),
  closeCategoryModal: document.querySelector("#closeCategoryModal"),
  newCategoryName: document.querySelector("#newCategoryName"),
  addCategory: document.querySelector("#addCategory"),
  categoryList: document.querySelector("#categoryList")
};

function normalizeName(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function uniqueCategories(list) {
  const seen = new Set();
  return list.map(normalizeName).filter((category) => {
    if (!category || seen.has(category)) return false;
    seen.add(category);
    return true;
  });
}

function normalizeProduct(product) {
  const salePrice = Number(product.salePrice ?? product.price ?? 0);
  return {
    ...product,
    category: normalizeName(product.category) || defaultCategories[0],
    purchasePrice: Number(product.purchasePrice ?? Math.round(salePrice * 0.45)),
    salePrice,
    stock: Math.max(0, Math.round(Number(product.stock) || 0)),
    image: product.image || ""
  };
}

function normalizeStore(rawStore) {
  const normalizedProducts = (rawStore.products || defaultProducts).map(normalizeProduct);
  const normalizedCategories = uniqueCategories([
    ...(rawStore.categories || defaultCategories),
    ...normalizedProducts.map((product) => product.category)
  ]);
  return {
    version: Number(rawStore.version || Date.now()),
    categories: normalizedCategories,
    products: normalizedProducts
  };
}

function loadStore() {
  const saved = localStorage.getItem(storageKey);
  if (!saved) {
    return normalizeStore({ products: structuredClone(defaultProducts), categories: defaultCategories, version: 1 });
  }

  try {
    return normalizeStore(JSON.parse(saved));
  } catch {
    return normalizeStore({ products: structuredClone(defaultProducts), categories: defaultCategories, version: 1 });
  }
}

function loadInitialStore() {
  const snapshotStore = readSnapshotFromUrl();
  if (snapshotStore) {
    localStorage.setItem(storageKey, JSON.stringify(snapshotStore));
    return snapshotStore;
  }
  return loadStore();
}

function writeStore(announce = true) {
  version = Date.now();
  store = normalizeStore({ products, categories, version });
  products = store.products;
  categories = store.categories;
  version = store.version;
  localStorage.setItem(storageKey, JSON.stringify(store));
  const syncPromise = syncStoreToServer(store);
  if (announce && channel) {
    channel.postMessage({ type: "store-updated", version });
  }
  return syncPromise;
}

function syncStoreToServer(nextStore) {
  return fetch(apiStoreUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(nextStore)
  })
    .then((response) => {
      remoteMode = response.ok;
      return response.ok;
    })
    .catch(() => {
      remoteMode = false;
      return false;
    });
}

function pullStoreFromServer(showMessage = false) {
  return fetch(`${apiStoreUrl}?t=${Date.now()}`, { cache: "no-store" })
    .then((response) => {
      if (!response.ok) throw new Error("no remote store");
      remoteMode = true;
      return response.json();
    })
    .then((remoteStore) => {
      if (remoteStore) acceptRemoteStore(remoteStore, showMessage);
    })
    .catch(() => {
      remoteMode = false;
    });
}

function readSnapshotFromUrl() {
  if (!window.location.hash.startsWith(snapshotPrefix)) return null;
  try {
    const encoded = window.location.hash.slice(snapshotPrefix.length);
    const base64 = encoded.replaceAll("-", "+").replaceAll("_", "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const json = decodeURIComponent(escape(atob(padded)));
    return normalizeStore(JSON.parse(json));
  } catch {
    return null;
  }
}

function encodeSnapshot(data) {
  const json = JSON.stringify(data);
  return btoa(unescape(encodeURIComponent(json))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function acceptRemoteStore(remoteStore, showMessage = true) {
  const nextStore = normalizeStore(remoteStore);
  if (nextStore.version <= version) return;
  if (dirtyProducts.size > 0) {
    showToast("有未保存修改，暂不覆盖当前编辑内容");
    return;
  }
  store = nextStore;
  products = store.products;
  categories = store.categories;
  version = store.version;
  dirtyProducts.clear();
  state.selected.clear();
  if (!categories.includes(state.category)) state.category = "all";
  render();
  if (showMessage) showToast("商品信息已同步最新修改");
}

function setupRealtimeSync() {
  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel(channelName);
    channel.addEventListener("message", (event) => {
      if (event.data?.type === "store-updated") {
        acceptRemoteStore(loadStore());
      }
    });
  }

  window.addEventListener("storage", (event) => {
    if (event.key === storageKey && event.newValue) {
      acceptRemoteStore(JSON.parse(event.newValue));
    }
  });

  window.setInterval(() => {
    pullStoreFromServer(false);
    acceptRemoteStore(loadStore());
  }, 1200);
}

function beijingTimestamp() {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day} ${value.hour}:${value.minute}:${value.second}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function markDirty(product) {
  dirtyProducts.add(product.id);
}

async function saveDirtyChanges() {
  if (dirtyProducts.size === 0) {
    showToast("当前没有待保存的修改");
    return;
  }

  const timestamp = beijingTimestamp();
  products.forEach((product) => {
    if (dirtyProducts.has(product.id)) {
      product.updated = timestamp;
    }
  });
  const count = dirtyProducts.size;
  dirtyProducts.clear();
  const synced = await writeStore(true);
  render();
  showToast(synced ? `已保存 ${count} 个商品，并同步给在线页面` : "已本地保存；公网同步需要配置 KV 环境变量");
}

function getFilteredProducts() {
  const keyword = state.keyword.trim().toLowerCase();
  const result = products.filter((product) => {
    const matchesKeyword =
      !keyword ||
      [product.name, product.sku, product.tags].some((value) => String(value).toLowerCase().includes(keyword));
    const matchesCategory = state.category === "all" || product.category === state.category;
    const matchesStatus = state.status === "all" || product.status === state.status;
    const matchesStock =
      state.stock === "all" ||
      (state.stock === "low" && product.stock > 0 && product.stock < 20) ||
      (state.stock === "soldout" && product.stock === 0) ||
      (state.stock === "healthy" && product.stock >= 20);
    return matchesKeyword && matchesCategory && matchesStatus && matchesStock;
  });

  if (!state.sortKey) return result;
  return [...result].sort((a, b) => {
    const direction = state.sortDirection === "asc" ? 1 : -1;
    return (Number(a[state.sortKey]) - Number(b[state.sortKey])) * direction;
  });
}

function renderCategoryFilter() {
  const current = categories.includes(state.category) ? state.category : "all";
  state.category = current;
  elements.categoryFilter.innerHTML = `<option value="all">全部类目</option>${categories
    .map((category) => `<option value="${escapeHtml(category)}" ${category === current ? "selected" : ""}>${escapeHtml(category)}</option>`)
    .join("")}`;
}

function renderMetrics() {
  elements.totalCount.textContent = products.length;
  elements.activeCount.textContent = products.filter((product) => product.status === "在售").length;
  elements.lowStockCount.textContent = products.filter((product) => product.stock > 0 && product.stock < 20).length;
  elements.soldOutCount.textContent = products.filter((product) => product.stock === 0).length;
}

function statusClass(status) {
  if (status === "在售") return "online";
  if (status === "下架") return "offline";
  return "review";
}

function stockClass(stock) {
  if (stock === 0) return "empty";
  if (stock < 20) return "low";
  return "";
}

function optionList(options, selectedValue) {
  return options
    .map((option) => `<option value="${escapeHtml(option)}" ${option === selectedValue ? "selected" : ""}>${escapeHtml(option)}</option>`)
    .join("");
}

function imageMarkup(product) {
  const imageContent = product.image
    ? `<img src="${product.image}" alt="${escapeHtml(product.name)}" />`
    : `<span aria-hidden="true">换图</span>`;

  return `
    <label class="product-thumb image-upload" title="点击替换商品图">
      ${imageContent}
      <input type="file" accept="image/*" data-image="${product.id}" aria-label="替换 ${escapeHtml(product.name)} 的商品图" />
    </label>
  `;
}

function renderRows() {
  const filteredProducts = getFilteredProducts();
  elements.productRows.innerHTML = filteredProducts
    .map(
      (product) => `
        <tr data-row="${product.id}" class="${dirtyProducts.has(product.id) ? "row-dirty" : ""}">
          <td class="check-cell">
            <input type="checkbox" data-select="${product.id}" aria-label="选择 ${escapeHtml(product.name)}" ${
        state.selected.has(product.id) ? "checked" : ""
      } />
          </td>
          <td>
            <div class="product-cell editable-product">
              ${imageMarkup(product)}
              <div class="product-edit-fields">
                <input class="inline-input product-name-input" data-field="name" data-id="${product.id}" value="${escapeHtml(product.name)}" aria-label="商品名称" />
                <div class="meta-edit-row">
                  <input class="inline-input small" data-field="sku" data-id="${product.id}" value="${escapeHtml(product.sku)}" aria-label="SKU" />
                  <input class="inline-input small" data-field="tags" data-id="${product.id}" value="${escapeHtml(product.tags)}" aria-label="标签" />
                </div>
              </div>
            </div>
          </td>
          <td>
            <select class="inline-select" data-field="category" data-id="${product.id}" aria-label="商品类目">
              ${optionList(categories, product.category)}
            </select>
          </td>
          <td>
            <label class="number-edit">
              <span>¥</span>
              <input class="inline-number" type="number" min="0" step="1" data-field="salePrice" data-id="${product.id}" value="${product.salePrice}" aria-label="商品售价" />
            </label>
          </td>
          <td>
            <label class="number-edit">
              <span>¥</span>
              <input class="inline-number" type="number" min="0" step="1" data-field="purchasePrice" data-id="${product.id}" value="${product.purchasePrice}" aria-label="商品采购价" />
            </label>
          </td>
          <td>
            <label class="stock-edit stock ${stockClass(product.stock)}">
              <input class="inline-number stock-number" type="number" min="0" step="1" data-field="stock" data-id="${product.id}" value="${product.stock}" aria-label="商品库存" />
              <span>件</span>
            </label>
          </td>
          <td>
            <select class="status-select tag ${statusClass(product.status)}" data-field="status" data-id="${product.id}" aria-label="上下架状态">
              ${optionList(statuses, product.status)}
            </select>
          </td>
          <td data-updated="${product.id}">
            ${escapeHtml(product.updated)}
            ${dirtyProducts.has(product.id) ? `<span class="dirty-badge">待保存</span>` : ""}
          </td>
          <td>
            <div class="row-actions">
              <button class="text-button" type="button" data-toggle="${product.id}">${
        product.status === "在售" ? "下架" : "上架"
      }</button>
              <button class="text-button" type="button" data-restock="${product.id}">补货</button>
              <button class="text-button delete" type="button" data-delete="${product.id}">删除</button>
            </div>
          </td>
        </tr>
      `
    )
    .join("");

  elements.emptyState.hidden = filteredProducts.length > 0;
  const visibleIds = new Set(filteredProducts.map((product) => product.id));
  const selectedVisibleCount = [...state.selected].filter((id) => visibleIds.has(id)).length;
  elements.selectAll.checked = filteredProducts.length > 0 && selectedVisibleCount === filteredProducts.length;
  elements.selectAll.indeterminate = selectedVisibleCount > 0 && selectedVisibleCount < filteredProducts.length;
}

function renderCategoryList() {
  elements.categoryList.innerHTML = categories
    .map(
      (category) => `
        <div class="category-item">
          <input class="inline-input" data-category-old="${escapeHtml(category)}" value="${escapeHtml(category)}" aria-label="编辑类目 ${escapeHtml(category)}" />
          <span>${products.filter((product) => product.category === category).length} 个商品</span>
          <button class="text-button delete" type="button" data-category-delete="${escapeHtml(category)}">删除</button>
        </div>
      `
    )
    .join("");
}

function renderSelection() {
  elements.selectedCount.textContent = state.selected.size;
  elements.selectionHint.textContent =
    dirtyProducts.size > 0
      ? `有 ${dirtyProducts.size} 个商品待保存，保存后实时同步在线页面`
      : "表格内字段可直接编辑，商品图可本地替换";
  elements.saveChanges.textContent = dirtyProducts.size > 0 ? `保存修改（${dirtyProducts.size}）` : "保存修改";
  elements.saveChanges.disabled = dirtyProducts.size === 0;
}

function render() {
  renderCategoryFilter();
  renderMetrics();
  renderRows();
  renderSelection();
  renderCategoryList();
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    elements.toast.classList.remove("show");
  }, 2200);
}

function updateSelected(id, checked) {
  if (checked) state.selected.add(id);
  else state.selected.delete(id);
  render();
}

function getProduct(id) {
  return products.find((item) => item.id === id);
}

function updateProductField(target) {
  const id = Number(target.dataset.id);
  const field = target.dataset.field;
  const product = getProduct(id);
  if (!product || !field) return;

  if (["purchasePrice", "salePrice"].includes(field)) {
    product[field] = Math.max(0, Number(target.value) || 0);
    target.value = product[field];
  } else if (field === "stock") {
    product.stock = Math.max(0, Math.round(Number(target.value) || 0));
    target.value = product.stock;
  } else if (field === "category") {
    product.category = normalizeName(target.value);
  } else {
    product[field] = target.value.trim();
  }

  markDirty(product);
  render();
}

function updateProductImage(input) {
  const id = Number(input.dataset.image);
  const product = getProduct(id);
  const file = input.files && input.files[0];
  if (!product || !file) return;

  if (!file.type.startsWith("image/")) {
    showToast("请选择图片文件");
    return;
  }

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    product.image = reader.result;
    markDirty(product);
    showToast(`${product.name} 商品图已替换，记得保存`);
    render();
  });
  reader.readAsDataURL(file);
}

function bulkUpdate(action) {
  const selectedProducts = products.filter((product) => state.selected.has(product.id));
  if (action !== "clear" && selectedProducts.length === 0) {
    showToast("请先选择需要操作的商品");
    return;
  }

  if (action === "online") {
    selectedProducts.forEach((product) => {
      product.status = "在售";
      markDirty(product);
    });
    showToast(`已标记上架 ${selectedProducts.length} 个商品，保存后生效`);
  }

  if (action === "offline") {
    selectedProducts.forEach((product) => {
      product.status = "下架";
      markDirty(product);
    });
    showToast(`已标记下架 ${selectedProducts.length} 个商品，保存后生效`);
  }

  if (action === "stock") {
    selectedProducts.forEach((product) => {
      product.stock += 20;
      markDirty(product);
    });
    showToast(`已为 ${selectedProducts.length} 个商品补库存，保存后生效`);
  }

  if (action === "clear") {
    state.selected.clear();
    showToast("已清空选择");
  }

  render();
}

function createProduct() {
  const nextId = products.length ? Math.max(...products.map((product) => product.id)) + 1 : 1;
  const product = {
    id: nextId,
    name: "新商品",
    sku: `SKU-NEW-${String(nextId).padStart(4, "0")}`,
    category: categories[0] || "未分类",
    purchasePrice: 45,
    salePrice: 99,
    stock: 20,
    status: "待审核",
    updated: "待保存",
    tags: "待编辑",
    image: ""
  };
  products.unshift(product);
  state.selected.clear();
  markDirty(product);
  render();
  showToast("已创建新商品，保存后登记更新时间");
}

function addCategory() {
  const name = normalizeName(elements.newCategoryName.value);
  if (!name) {
    showToast("请输入类目名称");
    return;
  }
  categories = uniqueCategories([...categories, name]);
  elements.newCategoryName.value = "";
  writeStore(true);
  render();
  showToast(`已新增类目：${name}`);
}

function renameCategory(oldName, newName) {
  const normalizedNewName = normalizeName(newName);
  if (!normalizedNewName) {
    showToast("类目名称不能为空");
    renderCategoryList();
    return;
  }

  products.forEach((product) => {
    if (product.category === oldName) {
      product.category = normalizedNewName;
      markDirty(product);
    }
  });
  categories = uniqueCategories(categories.map((category) => (category === oldName ? normalizedNewName : category)));
  if (state.category === oldName) state.category = normalizedNewName;
  writeStore(true);
  render();
  showToast(`类目已更新，同名类目已自动合并`);
}

function deleteCategory(category) {
  const fallback = categories.find((item) => item !== category) || "未分类";
  categories = uniqueCategories(categories.filter((item) => item !== category).concat(fallback));
  products.forEach((product) => {
    if (product.category === category) {
      product.category = fallback;
      markDirty(product);
    }
  });
  if (state.category === category) state.category = "all";
  writeStore(true);
  render();
  showToast(`已删除类目，相关商品转入 ${fallback}`);
}

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function exportData() {
  const headers = ["商品名称", "SKU", "类目", "采购价", "售价", "库存", "状态", "标签", "最近更新", "是否已上传图片"];
  const rows = products.map((product) => [
    product.name,
    product.sku,
    product.category,
    product.purchasePrice,
    product.salePrice,
    product.stock,
    product.status,
    product.tags,
    product.updated,
    product.image ? "是" : "否"
  ]);
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `商品信息表-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast("商品信息表已导出");
}

function copyText(text) {
  const fallbackCopy = () => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    return copied ? Promise.resolve() : Promise.reject(new Error("copy failed"));
  };

  if (navigator.clipboard?.writeText) {
    const clipboardWrite = navigator.clipboard.writeText(text);
    const timeout = new Promise((_, reject) => {
      window.setTimeout(() => reject(new Error("clipboard timeout")), 800);
    });
    return Promise.race([clipboardWrite, timeout]).catch(fallbackCopy);
  }

  return fallbackCopy();
}

function showShareUrlPanel(url) {
  let panel = document.querySelector("#shareUrlPanel");
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "shareUrlPanel";
    panel.className = "share-url-panel";
    panel.innerHTML = `
      <strong>公网协作网址</strong>
      <input id="shareUrlInput" readonly />
      <button class="secondary-button compact" type="button" id="selectShareUrl">选中网址</button>
    `;
    document.body.appendChild(panel);
    panel.querySelector("#selectShareUrl").addEventListener("click", () => {
      const input = panel.querySelector("#shareUrlInput");
      input.focus();
      input.select();
      showToast("网址已选中，可手动复制");
    });
  }
  const input = panel.querySelector("#shareUrlInput");
  input.value = url;
  input.focus();
  input.select();
}

async function copyShareUrl() {
  if (dirtyProducts.size > 0) {
    const timestamp = beijingTimestamp();
    products.forEach((product) => {
      if (dirtyProducts.has(product.id)) product.updated = timestamp;
    });
    dirtyProducts.clear();
    await writeStore(true);
  } else {
    await writeStore(false);
  }

  const snapshot = normalizeStore({ products, categories, version });
  const encoded = encodeSnapshot(snapshot);
  const isLocalPreview = ["127.0.0.1", "localhost"].includes(window.location.hostname);
  const collaborationBaseUrl = isLocalPreview ? publicBaseUrl : `${window.location.origin}${window.location.pathname}`;
  const shareUrl = remoteMode
    ? collaborationBaseUrl
    : `${collaborationBaseUrl}${snapshotPrefix}${encoded}`;
  if (new URL(shareUrl).origin === window.location.origin) {
    window.history.replaceState(null, "", shareUrl);
  }
  copyText(shareUrl)
    .then(() => showToast(remoteMode ? "已复制公网协作网址" : "已复制包含最新商品信息的网址"))
    .catch(() => {
      showShareUrlPanel(shareUrl);
      showToast("已生成公网网址，可在页面底部复制");
    });
  render();
}

elements.keywordInput.addEventListener("input", (event) => {
  state.keyword = event.target.value;
  render();
});

elements.categoryFilter.addEventListener("change", (event) => {
  state.category = event.target.value;
  render();
});

elements.statusFilter.addEventListener("change", (event) => {
  state.status = event.target.value;
  render();
});

elements.stockFilter.addEventListener("change", (event) => {
  state.stock = event.target.value;
  render();
});

elements.selectAll.addEventListener("change", (event) => {
  const checked = event.target.checked;
  getFilteredProducts().forEach((product) => {
    if (checked) state.selected.add(product.id);
    else state.selected.delete(product.id);
  });
  render();
});

elements.productRows.addEventListener("change", (event) => {
  const id = Number(event.target.dataset.select);
  if (id) {
    updateSelected(id, event.target.checked);
    return;
  }
  if (event.target.dataset.image) {
    updateProductImage(event.target);
    return;
  }
  if (event.target.dataset.field) {
    updateProductField(event.target);
  }
});

elements.productRows.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.dataset.field) {
    event.preventDefault();
    event.target.blur();
  }
});

elements.productRows.addEventListener("click", (event) => {
  const toggleId = Number(event.target.dataset.toggle);
  const restockId = Number(event.target.dataset.restock);
  const deleteId = Number(event.target.dataset.delete);

  if (toggleId) {
    const product = getProduct(toggleId);
    product.status = product.status === "在售" ? "下架" : "在售";
    markDirty(product);
    render();
  }

  if (restockId) {
    const product = getProduct(restockId);
    product.stock += 20;
    markDirty(product);
    render();
  }

  if (deleteId) {
    const product = getProduct(deleteId);
    products = products.filter((item) => item.id !== deleteId);
    state.selected.delete(deleteId);
    dirtyProducts.delete(deleteId);
    writeStore(true);
    showToast(`${product.name} 已删除`);
    render();
  }
});

elements.categoryList.addEventListener("change", (event) => {
  const oldName = event.target.dataset.categoryOld;
  if (oldName) renameCategory(oldName, event.target.value);
});

elements.categoryList.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.dataset.categoryOld) {
    event.preventDefault();
    event.target.blur();
  }
});

elements.categoryList.addEventListener("click", (event) => {
  const category = event.target.dataset.categoryDelete;
  if (category) deleteCategory(category);
});

document.querySelectorAll("[data-bulk]").forEach((button) => {
  button.addEventListener("click", () => bulkUpdate(button.dataset.bulk));
});

document.querySelectorAll("[data-sort]").forEach((button) => {
  button.addEventListener("click", () => {
    const key = button.dataset.sort;
    if (state.sortKey === key) state.sortDirection = state.sortDirection === "asc" ? "desc" : "asc";
    else {
      state.sortKey = key;
      state.sortDirection = "asc";
    }
    showToast(`${button.textContent}已按${state.sortDirection === "asc" ? "升序" : "降序"}排列`);
    render();
  });
});

elements.createProduct.addEventListener("click", createProduct);
elements.exportData.addEventListener("click", exportData);
elements.copyShareUrl.addEventListener("click", copyShareUrl);
elements.saveChanges.addEventListener("click", saveDirtyChanges);
elements.categorySettings.addEventListener("click", () => {
  elements.categoryModal.hidden = false;
  elements.newCategoryName.focus();
});
elements.closeCategoryModal.addEventListener("click", () => {
  elements.categoryModal.hidden = true;
});
elements.categoryModal.addEventListener("click", (event) => {
  if (event.target === elements.categoryModal) elements.categoryModal.hidden = true;
});
elements.addCategory.addEventListener("click", addCategory);
elements.newCategoryName.addEventListener("keydown", (event) => {
  if (event.key === "Enter") addCategory();
});

document.querySelector("#resetFilters").addEventListener("click", () => {
  state.keyword = "";
  state.category = "all";
  state.status = "all";
  state.stock = "all";
  state.sortKey = "";
  state.sortDirection = "asc";
  elements.keywordInput.value = "";
  elements.statusFilter.value = "all";
  elements.stockFilter.value = "all";
  showToast("已重置筛选条件");
  render();
});

setupRealtimeSync();
render();
pullStoreFromServer(false);
