---
layout: default
title: Peach Please 2026
body_class: page-home
---

<section class="beat beat-left" id="beat-who">
  <div class="beat-text">
    <h2>Who we are</h2>
    <p>Peach Please is a rowdy and randy group of folx who come together to create an explicitly queer, sex-positive space at Nowhere. Now in our third year on the playa, we're an international mix of people who share a love of queerness, radical self-expression, and each other.</p>
    <p>We welcome queer people of all flavours — and our allies who show up with genuine care and respect for the space we're building.</p>
  </div>
  <div class="beat-photos">
    {% for photo in site.data.home_photos.who %}
      <img src="{{ photo }}" alt="Peach Please moment" loading="lazy" class="beat-photo">
    {% endfor %}
  </div>
</section>

<section class="beat beat-right" id="beat-what">
  <div class="beat-text">
    <h2>What happens here</h2>
    <ul class="beat-list">
      <li>Workshops on queerness, pleasure, and self-expression</li>
      <li>Social and sexual gatherings in a consent-forward space</li>
      <li>An orgy space and cruising area</li>
      <li>A chill space to decompress and connect</li>
      <li>Nourishing plant-based meals and cold drinks</li>
      <li>A shower with actual good pressure</li>
      <li>A shaded, welcoming home on the playa</li>
    </ul>
  </div>
  <div class="beat-photos">
    {% for photo in site.data.home_photos.what %}
      <img src="{{ photo }}" alt="Peach Please moment" loading="lazy" class="beat-photo">
    {% endfor %}
  </div>
</section>

<section class="beat beat-left" id="beat-join">
  <div class="beat-text">
    <h2>Come join us</h2>
    <p>We're looking for people who want to be part of Peach Please for 2026. Active participation is what makes this space what it is — whether you're facilitating workshops, building the camp, cooking meals, or holding space for others.</p>
    <p>Members get food (plant-based), water, shower access, shade, and a workspace. In return, we ask for real involvement and a sliding-scale barrio fee.</p>
    <p><a href="/apply" class="beat-cta">Apply for Membership</a></p>
    <p class="beat-footnote">Peach Please is at <a href="https://nowherefestival.com">Nowhere 2026</a> — a participatory burn event in Spain, summer 2026.</p>
  </div>
  <div class="beat-photos">
    {% for photo in site.data.home_photos.join %}
      <img src="{{ photo }}" alt="Peach Please moment" loading="lazy" class="beat-photo">
    {% endfor %}
  </div>
</section>
