'use strict';

/**
 * add event on multiple elements (with null guard)
 */
const addEventOnElements = function (elements, eventType, callback, options) {
  if (!elements || !elements.length) return;
  for (let i = 0, len = elements.length; i < len; i++) {
    elements[i].addEventListener(eventType, callback, options);
  }
}

/**
 * MOBILE NAVBAR
 */
const navbar = document.querySelector("[data-navbar]");
const navToggler = document.querySelector("[data-nav-toggler]");
const navLinks = document.querySelectorAll("[data-nav-link]");

if (navToggler && navbar) {
  const toggleNav = function () {
    navbar.classList.toggle("active");
    navToggler.classList.toggle("active");
    const expanded = navToggler.getAttribute("aria-expanded") === "true";
    navToggler.setAttribute("aria-expanded", String(!expanded));
  }
  navToggler.addEventListener("click", toggleNav);

  const navClose = () => {
    navbar.classList.remove("active");
    navToggler.classList.remove("active");
    navToggler.setAttribute("aria-expanded", "false");
  }
  addEventOnElements(navLinks, "click", navClose);
}

/**
 * HEADER and BACK TOP BTN
 */
const header = document.querySelector("[data-header]");
const backTopBtn = document.querySelector("[data-back-top-btn]");

if (header || backTopBtn) {
  const activeEl = function () {
    if (window.scrollY > 100) {
      if (header) header.classList.add("active");
      if (backTopBtn) backTopBtn.classList.add("active");
    } else {
      if (header) header.classList.remove("active");
      if (backTopBtn) backTopBtn.classList.remove("active");
    }
  }
  window.addEventListener("scroll", activeEl, { passive: true });
}

/**
 * Button hover ripple effect
 */
const buttons = document.querySelectorAll("[data-btn]");
const buttonHoverRipple = function (event) {
  this.style.setProperty("--top", `${event.offsetY}px`);
  this.style.setProperty("--left", `${event.offsetX}px`);
}
addEventOnElements(buttons, "mousemove", buttonHoverRipple);

/**
 * Scroll reveal
 */
const revealElements = document.querySelectorAll("[data-reveal]");

if (revealElements.length) {
  const revealElementOnScroll = function () {
    for (let i = 0, len = revealElements.length; i < len; i++) {
      const isElementInsideWindow = revealElements[i].getBoundingClientRect().top < window.innerHeight / 1.1;
      if (isElementInsideWindow) {
        revealElements[i].classList.add("revealed");
      }
    }
  }
  window.addEventListener("scroll", revealElementOnScroll, { passive: true });
  window.addEventListener("load", revealElementOnScroll);
}

/**
 * Custom cursor
 */
const cursor = document.querySelector("[data-cursor]");

if (cursor) {
  const hoverElements = [...document.querySelectorAll("a"), ...document.querySelectorAll("button")];
  const cursorMove = function (event) {
    cursor.style.top = `${event.clientY}px`;
    cursor.style.left = `${event.clientX}px`;
  }
  window.addEventListener("mousemove", cursorMove, { passive: true });

  addEventOnElements(hoverElements, "mouseover", function () {
    cursor.classList.add("hovered");
  });
  addEventOnElements(hoverElements, "mouseout", function () {
    cursor.classList.remove("hovered");
  });
}
