(function () {
  const STORAGE = {
    cart: "flowering_cart",
    favorites: "flowering_favorites",
    reviews: "flowering_reviews",
    orders: "flowering_orders",
  };

  let state = {
    cart: load(STORAGE.cart, []),
    favorites: load(STORAGE.favorites, []),
    reviews: load(STORAGE.reviews, null) || [...DEFAULT_REVIEWS],
    orders: load(STORAGE.orders, []),
    filter: "all",
    reviewRating: 5,
    currentPage: "home",
  };

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function save(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
  }

  function getProduct(id) {
    return PRODUCTS.find((p) => p.id === id);
  }

  function formatPrice(n) {
    return n.toLocaleString("ru-RU");
  }

  function formatDate(iso) {
    return new Date(iso).toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("toast--visible");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("toast--visible"), 3200);
  }

  /* ——— Phone validation (RU) ——— */
  function normalizePhone(str) {
    return str.replace(/\D/g, "");
  }

  function isValidPhone(str) {
    const digits = normalizePhone(str);
    if (digits.length === 11 && (digits[0] === "7" || digits[0] === "8")) {
      return digits[1] === "9";
    }
    if (digits.length === 10 && digits[0] === "9") return true;
    return false;
  }

  function formatPhoneDisplay(str) {
    const d = normalizePhone(str);
    let n = d;
    if (n.length === 11 && (n[0] === "7" || n[0] === "8")) n = n.slice(1);
    if (n.length !== 10) return str;
    return `+7 (${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6, 8)}-${n.slice(8, 10)}`;
  }

  /* ——— Routing ——— */
  const PAGES = ["home", "catalog", "events", "reviews", "favorites", "orders", "cart"];

  function navigate(page) {
    if (!PAGES.includes(page)) page = "home";
    state.currentPage = page;
    location.hash = page === "home" ? "" : page;

    document.querySelectorAll(".page").forEach((el) => {
      el.classList.toggle("page--active", el.id === `page-${page}`);
    });

    document.querySelectorAll(".nav__link").forEach((link) => {
      link.classList.toggle("nav__link--active", link.dataset.nav === page);
    });

    closeMenu();
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderPage(page);
  }

  function renderPage(page) {
    switch (page) {
      case "catalog":
        renderCatalog();
        break;
      case "favorites":
        renderFavorites();
        break;
      case "cart":
        renderCart();
        break;
      case "reviews":
        renderReviews();
        break;
      case "events":
        renderEvents();
        break;
      case "orders":
        renderOrders();
        break;
    }
    updateBadges();
  }

  function parseHash() {
    const h = (location.hash || "#home").replace("#", "");
    navigate(PAGES.includes(h) ? h : "home");
  }

  /* ——— Product card HTML ——— */
  function productCardHTML(p, context) {
    const inFav = state.favorites.includes(p.id);
    const inCart = state.cart.find((c) => c.id === p.id);
    return `
      <article class="product-card card" data-id="${p.id}">
        <img class="product-card__img" src="${p.image}" alt="${p.name}" loading="lazy" width="600" height="450">
        <div class="product-card__body">
          <p class="product-card__tag">${p.tag}${p.hit ? ' · <span style="color:var(--rose-deep)">хит</span>' : ""}</p>
          <h3 class="product-card__title">${p.name}</h3>
          <p class="product-card__desc">${p.desc}</p>
          <div class="product-card__footer">
            <span class="product-card__price">${formatPrice(p.price)} ₽</span>
            <div class="product-card__actions">
              <button type="button" class="btn-fav ${inFav ? "btn-fav--active" : ""}" data-fav="${p.id}" aria-label="${inFav ? "Убрать из избранного" : "В избранное"}">${inFav ? "В избранном" : "В избранное"}</button>
              ${context !== "favorites" ? `<button type="button" class="btn btn--primary btn--small" data-add="${p.id}">${inCart ? "Ещё" : "В корзину"}</button>` : `<button type="button" class="btn btn--primary btn--small" data-add="${p.id}">В корзину</button>`}
            </div>
          </div>
        </div>
      </article>`;
  }

  function renderCatalog() {
    const grid = document.getElementById("catalog-grid");
    const list = PRODUCTS.filter(
      (p) => state.filter === "all" || p.category === state.filter
    );
    grid.innerHTML = list.map((p) => productCardHTML(p, "catalog")).join("");
  }

  function renderFavorites() {
    const grid = document.getElementById("favorites-grid");
    const empty = document.getElementById("favorites-empty");
    const items = state.favorites.map(getProduct).filter(Boolean);
    grid.innerHTML = items.map((p) => productCardHTML(p, "favorites")).join("");
    empty.style.display = items.length ? "none" : "block";
    grid.style.display = items.length ? "grid" : "none";
  }

  function renderCart() {
    const container = document.getElementById("cart-items");
    const empty = document.getElementById("cart-empty");
    const summary = document.getElementById("cart-summary");
    const fields = document.getElementById("checkout-fields");
    const note = document.getElementById("checkout-disabled");

    if (!state.cart.length) {
      container.innerHTML = "";
      empty.style.display = "block";
      summary.style.display = "none";
      fields.disabled = true;
      note.style.display = "block";
      document.getElementById("cart-total").textContent = "0";
      document.getElementById("cart-count-hint").textContent = "0 товаров";
      return;
    }

    empty.style.display = "none";
    summary.style.display = "block";
    fields.disabled = false;
    note.style.display = "none";

    let total = 0;
    let count = 0;

    container.innerHTML = state.cart
      .map((item) => {
        const p = getProduct(item.id);
        if (!p) return "";
        const sub = p.price * item.qty;
        total += sub;
        count += item.qty;
        return `
          <div class="cart-item card" data-cart-id="${p.id}">
            <img class="cart-item__img" src="${p.image}" alt="">
            <div class="cart-item__info">
              <p class="cart-item__title">${p.name}</p>
              <p class="cart-item__price">${formatPrice(p.price)} ₽ × ${item.qty} = ${formatPrice(sub)} ₽</p>
            </div>
            <div class="cart-item__qty">
              <button type="button" class="qty-btn" data-qty-minus="${p.id}" aria-label="Уменьшить">−</button>
              <span>${item.qty}</span>
              <button type="button" class="qty-btn" data-qty-plus="${p.id}" aria-label="Увеличить">+</button>
            </div>
            <button type="button" class="cart-item__remove" data-remove="${p.id}">Удалить</button>
          </div>`;
      })
      .join("");

    document.getElementById("cart-total").textContent = formatPrice(total);
    const word =
      count % 10 === 1 && count % 100 !== 11
        ? "товар"
        : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 10 || count % 100 >= 20)
          ? "товара"
          : "товаров";
    document.getElementById("cart-count-hint").textContent = `${count} ${word}`;
    initDateInput();
  }

  function renderReviews() {
    const list = document.getElementById("reviews-list");
    const sorted = [...state.reviews].sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    );
    list.innerHTML = sorted
      .map(
        (r) => `
      <article class="review-card card">
        <div class="review-card__header">
          <span class="review-card__name">${escapeHtml(r.name)}</span>
          <span class="review-card__date">${formatDate(r.date)}</span>
        </div>
        <div class="review-stars" aria-label="Оценка ${r.rating} из 5">${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</div>
        <p>${escapeHtml(r.text)}</p>
      </article>`
      )
      .join("");
  }

  function renderEvents() {
    const el = document.getElementById("events-content");
    const hits = PRODUCTS.filter((p) => p.hit);

    el.innerHTML = `
      <div class="event-block card event-block--highlight">
        <h2>Акции и скидки</h2>
        <ul class="event-list">
          ${EVENTS_DATA.promotions
            .map(
              (p) => `
            <li>
              <div>
                <strong>${p.title}</strong>
                <p>${p.desc}</p>
              </div>
              <span class="event-badge">до ${p.until}</span>
            </li>`
            )
            .join("")}
        </ul>
      </div>

      <div class="event-block card">
        <h2>Хиты продаж</h2>
        <p>Самые любимые букеты наших гостей</p>
        <div class="hits-grid">
          ${hits
            .map(
              (p) => `
            <div class="hit-item">
              <strong>${p.name}</strong>
              <p>${formatPrice(p.price)} ₽</p>
              <button type="button" class="btn btn--ghost btn--small" data-nav-catalog="${p.id}" style="margin-top:8px">В каталог</button>
            </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="event-block card">
        <h2>События</h2>
        <ul class="event-list">
          ${EVENTS_DATA.events
            .map(
              (e) => `
            <li>
              <div>
                <strong>${e.title}</strong>
                <p>${e.place}</p>
              </div>
              <span class="event-badge">${e.date}</span>
            </li>`
            )
            .join("")}
        </ul>
      </div>

      <div class="event-block card">
        <h2>Программа лояльности Flowering Club</h2>
        <p>Копите баллы с каждым заказом и обменивайте на скидки и подарки.</p>
        <div class="loyalty-steps">
          ${EVENTS_DATA.loyalty
            .map(
              (l) => `
            <div class="loyalty-step">
              <span>${l.step}</span>
              <strong>${l.label}</strong>
              <p>${l.bonus}</p>
            </div>`
            )
            .join("")}
        </div>
      </div>`;
  }

  function escapeHtml(s) {
    const d = document.createElement("div");
    d.textContent = s;
    return d.innerHTML;
  }

  const PAYMENT_LABELS = {
    card: "Банковская карта",
    online: "Онлайн (СБП)",
    cash: "Наличными курьеру",
  };

  function formatDateTime(iso) {
    return new Date(iso).toLocaleString("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function formatDeliveryDate(iso) {
    return new Date(iso + "T12:00:00").toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  function renderOrders() {
    const list = document.getElementById("orders-list");
    const empty = document.getElementById("orders-empty");
    const sorted = [...state.orders].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    if (!sorted.length) {
      list.innerHTML = "";
      list.style.display = "none";
      empty.style.display = "block";
      return;
    }

    empty.style.display = "none";
    list.style.display = "flex";

    list.innerHTML = sorted
      .map((order) => {
        const itemsHtml = order.items
          .map(
            (item) =>
              `<li><span>${escapeHtml(item.name)} × ${item.qty}</span><span>${formatPrice(item.price * item.qty)} ₽</span></li>`
          )
          .join("");

        return `
          <article class="order-card card">
            <div class="order-card__header">
              <div>
                <p class="order-card__id">Заказ ${escapeHtml(order.number)}</p>
                <p class="order-card__date">Оформлен ${formatDateTime(order.createdAt)}</p>
              </div>
              <span class="order-status">${escapeHtml(order.status)}</span>
            </div>
            <ul class="order-card__items">${itemsHtml}</ul>
            <dl class="order-card__meta">
              <div><dt>Адрес</dt><dd>${escapeHtml(order.address)}</dd></div>
              <div><dt>Телефон</dt><dd>${escapeHtml(order.phone)}</dd></div>
              <div><dt>Доставка</dt><dd>${formatDeliveryDate(order.deliveryDate)}, ${escapeHtml(order.deliveryTime)}</dd></div>
              <div><dt>Оплата</dt><dd>${escapeHtml(order.paymentLabel)}</dd></div>
            </dl>
            <p class="order-card__total">Итого: ${formatPrice(order.total)} ₽</p>
          </article>`;
      })
      .join("");
  }

  /* ——— Cart & favorites ——— */
  function addToCart(id) {
    const item = state.cart.find((c) => c.id === id);
    if (item) item.qty += 1;
    else state.cart.push({ id, qty: 1 });
    save(STORAGE.cart, state.cart);
    updateBadges();
    const p = getProduct(id);
    showToast(`«${p.name}» добавлен в корзину`);
    if (state.currentPage === "cart") renderCart();
  }

  function changeQty(id, delta) {
    const item = state.cart.find((c) => c.id === id);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) state.cart = state.cart.filter((c) => c.id !== id);
    save(STORAGE.cart, state.cart);
    renderCart();
    updateBadges();
  }

  function removeFromCart(id) {
    state.cart = state.cart.filter((c) => c.id !== id);
    save(STORAGE.cart, state.cart);
    renderCart();
    updateBadges();
    showToast("Товар удалён из корзины");
  }

  function toggleFavorite(id) {
    const i = state.favorites.indexOf(id);
    if (i >= 0) {
      state.favorites.splice(i, 1);
      showToast("Убрано из избранного");
    } else {
      state.favorites.push(id);
      showToast("Добавлено в избранное");
    }
    save(STORAGE.favorites, state.favorites);
    updateBadges();
    if (state.currentPage === "catalog") renderCatalog();
    if (state.currentPage === "favorites") renderFavorites();
  }

  function updateBadges() {
    const cartCount = state.cart.reduce((s, c) => s + c.qty, 0);
    document.getElementById("cart-badge").textContent = cartCount;
    document.getElementById("fav-badge").textContent = state.favorites.length;
  }

  /* ——— Date input: no past dates ——— */
  function todayISO() {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  }

  function initDateInput() {
    const input = document.getElementById("order-date");
    if (!input) return;
    input.min = todayISO();
    if (input.value && input.value < input.min) input.value = "";
  }

  /* ——— Checkout ——— */
  function validateCheckout() {
    const phoneEl = document.getElementById("order-phone");
    const phoneErr = document.getElementById("phone-error");
    const address = document.getElementById("order-address").value.trim();
    const phone = phoneEl.value.trim();
    const date = document.getElementById("order-date").value;
    const time = document.getElementById("order-time").value;

    phoneErr.textContent = "";
    phoneEl.classList.remove("input--error");

    if (!address) {
      showToast("Укажите адрес доставки");
      return false;
    }

    if (!isValidPhone(phone)) {
      phoneErr.textContent =
        "Неверный номер телефона. Укажите российский мобильный: +7 (9XX) XXX-XX-XX";
      phoneEl.classList.add("input--error");
      phoneEl.focus();
      return false;
    }

    if (!date) {
      showToast("Выберите дату доставки");
      return false;
    }

    if (date < todayISO()) {
      showToast("Нельзя оформить заказ на прошедшую дату");
      return false;
    }

    if (!time) {
      showToast("Выберите время доставки");
      return false;
    }

    return true;
  }

  function handleCheckout(e) {
    e.preventDefault();
    if (!state.cart.length) {
      showToast("Корзина пуста");
      return;
    }
    if (!validateCheckout()) return;

    const payment = document.querySelector('input[name="payment"]:checked').value;
    const address = document.getElementById("order-address").value.trim();
    const phone = formatPhoneDisplay(document.getElementById("order-phone").value.trim());
    const deliveryDate = document.getElementById("order-date").value;
    const deliveryTime = document.getElementById("order-time").value;

    let total = 0;
    const items = state.cart
      .map((item) => {
        const p = getProduct(item.id);
        if (!p) return null;
        total += p.price * item.qty;
        return { id: p.id, name: p.name, qty: item.qty, price: p.price };
      })
      .filter(Boolean);

    const order = {
      id: "ord-" + Date.now(),
      number: String(10000 + state.orders.length + 1),
      createdAt: new Date().toISOString(),
      items,
      total,
      address,
      phone,
      deliveryDate,
      deliveryTime,
      payment,
      paymentLabel: PAYMENT_LABELS[payment],
      status: "Принят",
    };

    state.orders.unshift(order);
    save(STORAGE.orders, state.orders);

    state.cart = [];
    save(STORAGE.cart, state.cart);
    document.getElementById("checkout-form").reset();
    initDateInput();

    renderCart();
    updateBadges();
    showToast("Заказ оформлен. Подробности — в разделе «Заказы»");
    navigate("orders");
  }

  /* ——— Reviews form ——— */
  function handleReviewSubmit(e) {
    e.preventDefault();
    const name = document.getElementById("review-name").value.trim();
    const text = document.getElementById("review-text").value.trim();
    if (!name || !text) return;

    state.reviews.unshift({
      id: "r" + Date.now(),
      name,
      rating: state.reviewRating,
      text,
      date: new Date().toISOString().slice(0, 10),
    });
    save(STORAGE.reviews, state.reviews);
    e.target.reset();
    state.reviewRating = 5;
    document.querySelectorAll(".star-btn").forEach((b) => {
      b.classList.toggle("star-btn--active", b.dataset.star === "5");
    });
    renderReviews();
    showToast("Спасибо за ваш отзыв!");
  }

  /* ——— Menu ——— */
  function closeMenu() {
    document.getElementById("nav").classList.remove("nav--open");
    document.getElementById("burger").setAttribute("aria-expanded", "false");
  }

  function toggleMenu() {
    const nav = document.getElementById("nav");
    const open = nav.classList.toggle("nav--open");
    document.getElementById("burger").setAttribute("aria-expanded", open);
  }

  /* ——— Event delegation ——— */
  document.addEventListener("click", (e) => {
    const nav = e.target.closest("[data-nav]");
    if (nav) {
      e.preventDefault();
      navigate(nav.dataset.nav);
      return;
    }

    const fav = e.target.closest("[data-fav]");
    if (fav) {
      toggleFavorite(fav.dataset.fav);
      return;
    }

    const add = e.target.closest("[data-add]");
    if (add) {
      addToCart(add.dataset.add);
      return;
    }

    const minus = e.target.closest("[data-qty-minus]");
    if (minus) {
      changeQty(minus.dataset.qtyMinus, -1);
      return;
    }

    const plus = e.target.closest("[data-qty-plus]");
    if (plus) {
      changeQty(plus.dataset.qtyPlus, 1);
      return;
    }

    const rem = e.target.closest("[data-remove]");
    if (rem) {
      removeFromCart(rem.dataset.remove);
      return;
    }

    const star = e.target.closest(".star-btn");
    if (star) {
      state.reviewRating = Number(star.dataset.star);
      document.querySelectorAll(".star-btn").forEach((b) => {
        b.classList.toggle("star-btn--active", Number(b.dataset.star) <= state.reviewRating);
      });
      return;
    }

    const hitBtn = e.target.closest("[data-nav-catalog]");
    if (hitBtn) {
      navigate("catalog");
    }

    const filter = e.target.closest(".filter-btn");
    if (filter) {
      document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("filter-btn--active"));
      filter.classList.add("filter-btn--active");
      state.filter = filter.dataset.filter;
      renderCatalog();
    }
  });

  document.getElementById("burger").addEventListener("click", toggleMenu);
  document.getElementById("checkout-form").addEventListener("submit", handleCheckout);
  document.getElementById("review-form").addEventListener("submit", handleReviewSubmit);

  document.getElementById("order-phone").addEventListener("blur", function () {
    if (isValidPhone(this.value)) {
      this.value = formatPhoneDisplay(this.value);
      document.getElementById("phone-error").textContent = "";
      this.classList.remove("input--error");
    }
  });

  document.getElementById("order-phone").addEventListener("input", function () {
    if (isValidPhone(this.value)) {
      document.getElementById("phone-error").textContent = "";
      this.classList.remove("input--error");
    }
  });

  window.addEventListener("hashchange", parseHash);

  /* ——— Init ——— */
  parseHash();
  initDateInput();
  updateBadges();
})();
