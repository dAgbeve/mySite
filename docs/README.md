# Personal site

A small Jekyll site in the style of [al-folio](https://github.com/alshedivat/al-folio): one stylesheet, one script, no plugins.
GitHub Pages builds it on every push, so there is nothing to install or run on a server.

## Put it online

On GitHub: **Settings → Pages → Build and deployment → Deploy from a branch**, then pick branch `master` and folder `/docs`.
The site is served at `https://agbeve.com` (set by the `CNAME` file; DNS must point at GitHub Pages).

## Where things are

| To change                         | Edit                                             |
| --------------------------------- | ------------------------------------------------ |
| Name, social links, contact form  | `_config.yml`                                    |
| Home page text and photo          | `index.md`, `assets/img/prof_pic.jpg`            |
| News items on the home page       | `_data/news.yml`                                 |
| Publications                      | `_data/publications.yml`                         |
| Project cards                     | `_data/projects.yml`                             |
| CV                                | `cv.html`                                        |
| A new blog post                   | add `_posts/YYYY-MM-DD-title.md`                 |
| Colours, fonts, spacing           | the variables at the top of `assets/css/main.css` |
| Menu, footer, page frame          | `_layouts/default.html`                          |

A page shows up in the menu when its front matter has `nav: true`; `nav_order` sets its position.

## Contact form

The form posts to a form service, which emails you the message. Your address never appears on the site.

1. Create a form at a service such as [Formspree](https://formspree.io) and confirm your email there.
2. Copy the endpoint it gives you (it looks like `https://formspree.io/f/abcdwxyz`).
3. Paste it into `contact_form_endpoint` in `_config.yml` and push.

The "contact" menu entry and the envelope icon on the home page appear once that setting is filled in.

## Preview on your own machine (optional)

```sh
cd docs
bundle install
bundle exec jekyll serve
```

Then open <http://localhost:4000/>.
