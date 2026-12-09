const axios = require("axios");
const XLSX = require("xlsx");
const cheerio = require("cheerio");

const API = "https://www.elc.co.uk/raising-little-explorers/wp-json/wp/v2/posts";

async function getAllPosts() {
  let posts = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    console.log(`Fetching API page ${page}...`);

    const response = await axios.get(API, {
      params: {
        page,
        per_page: 100,
        _embed: true,
      },
    });

    posts.push(...response.data);
    totalPages = Number(response.headers["x-wp-totalpages"]);
    page++;
  }

  return posts;
}


async function getBlogHtml(url) {
  try {
    const response = await axios.get(url, { timeout: 20000 });
    const $ = cheerio.load(response.data);

    // Select the actual article content column.
    const article = $(
  ".section-news-single .row-news-single > " +
  ".col-xs-12.col-sm-10.col-md-8.col-md-offset-2.col-lg-6.col-lg-offset-3"
).first();

if (!article.length) {
  console.log("WARNING: Article content not found: " + url);
  return "";
}

// Get only the actual article content sections
const contentSections = article.find(".section-content");

const blogHtml = contentSections.map((_, section) => {
  return $(section).html();
}).get().join("\n");

// Check extracted content
console.log(
  "Article extracted: " + blogHtml.length +
  " characters | " +
  (contentSections.find("p").length) + " paragraphs | " +
  (contentSections.find("h2, h3").length) + " headings | " +
  (contentSections.find("img").length) + " images"
);

return blogHtml;

  } catch (err) {
    console.log("ERROR fetching " + url + ": " + err.message);
    return "";
  }
}



function cleanHTML(html = "") {
  const $ = cheerio.load(html);
  return $.text().replace(/\\s+/g, " ").trim();
}

function extractLinks(html = "") {
  const $ = cheerio.load(html);
  const links = [];
  $("a").each((_, el) => {
    const href = $(el).attr("href");
    if (href) links.push(href);
  });
  return [...new Set(links)].join(", ");
}

function cleanBlogHtml(html = "") {
  const $ = cheerio.load(html, null, false);

  // Remove link tags but keep their text and any images inside them
  $("a").each((_, el) => {
    $(el).replaceWith($(el).contents());
  });

  // Remove all div wrappers but preserve their contents
  $("div").each((_, el) => {
    $(el).replaceWith($(el).contents());
  });

  return $.root().html() || "";
}

function extractImages(html = "") {
  const $ = cheerio.load(html);
  const images = [];
  $("img").each((_, el) => {
    const src = $(el).attr("src");
    if (src) images.push(src);
  });
  return [...new Set(images)].join("\\n");
}

function extractVideos(html = "") {
  const regex = /https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be|facebook\.com)[^\s"'<>]+/g;
  const matches = html.match(regex);
  return matches ? [...new Set(matches)].join("\n") : "";
}

function extractSpotify(html = "") {
  const regex = /https?:\/\/open\.spotify\.com[^\s"'<>]+/g;
  const matches = html.match(regex);
  return matches ? [...new Set(matches)].join("\n") : "";
}

async function run() {
  const posts = await getAllPosts();
  console.log(`Found ${posts.length} posts`);

  const rows = [];

  for (let i = 0; i < posts.length; i++) {
    const post = posts[i];
console.log(`[${i + 1}/${posts.length}] Processing ${post.slug}`);

const blogHtml = await getBlogHtml(post.link);

if (!blogHtml) {
  console.log(`WARNING: Could not extract .entry-content for ${post.slug} (${post.link})`);
} else {
  console.log(`Extracted ${blogHtml.length} characters of HTML`);
}

    const author =
      post._embedded?.author?.[0]?.name || "";

    const authorImage =
      post._embedded?.author?.[0]?.avatar_urls?.["96"] || "";

    const featuredImage =
      post._embedded?.["wp:featuredmedia"]?.[0]?.source_url || "";

    const categories =
      post._embedded?.["wp:term"]?.[0]?.map((x) => x.name).join(", ") || "";

    const tags =
      post._embedded?.["wp:term"]?.[1]?.map((x) => x.name).join(", ") || "";

    rows.push({
      "Blog Title": post.title?.rendered || "",
      Slug: post.slug || "",
      "Meta Title": post.yoast_head_json?.title || "",
      "Meta Description": post.yoast_head_json?.description || "",
      Categories: categories,
      "Tags (if any)": tags,
      "Author (if different to brand name)": author,
      "Link to Author Logo Imagery": authorImage,
      "Buy Now CTA (if any)": "",
      "Blank 1": "",
      Blog: cleanBlogHtml(blogHtml),
      "Hyperlinks to insert (if any)": extractLinks(blogHtml),
      Excerpt: cleanHTML(blogHtml),
      "Blank 2": "",
      "Links to Imagery": featuredImage || extractImages(blogHtml),
      "Youtube or Facebook Video Links (if any)": extractVideos(blogHtml),
      "Spotify audio/playlist Link (if any)": extractSpotify(blogHtml),
    });

    // Be polite to the server
    await new Promise((r) => setTimeout(r, 200));
  }

  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(workbook, worksheet, "Blog");
  XLSX.writeFile(workbook, "elc-wordpress-blog-export.xlsx");

  console.log("DONE - elc wordpress-blog-export.xlsx created");
}

run();