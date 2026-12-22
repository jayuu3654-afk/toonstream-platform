import crypto from "crypto";
import { ObjectId } from "mongodb";

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export default async function commentRoutes(app) {

  const db = () => app.mongo.db;

  /* ---------------------------
     RENDER COMMENTS (HTML)
  ---------------------------- */
  function renderComments(comments, parentId = null, emailCookie = "", state = { index: 0 }) {

    let html = parentId
      ? `<ol class="children">`
      : `<ul class="comment-list">`;

    for (const c of comments.filter(x =>
      String(x.parent_id ?? "") === String(parentId ?? "")
    )) {

      // moderation check
      if (
        !c.approved &&
        String(c.email || "").toLowerCase() !== String(emailCookie || "").toLowerCase()
      ) {
        continue;
      }

      const cid = escapeHtml(c._id.toString());

      const hiddenClass =
        !parentId && state.index >= 15
          ? "comment hidden-comment"
          : "comment";

      state.index++;

      const safeAuthor = escapeHtml(c.author || "Anonymous");

      const gravatar = `https://www.gravatar.com/avatar/${
        crypto
          .createHash("md5")
          .update(String(c.email || "").toLowerCase())
          .digest("hex")
      }?s=50&d=mm`;

      let content = escapeHtml(c.content || "").replace(/\n/g, "<br>");

      // mention parent
      if (c.parent_id) {
        const parent = comments.find(
          x => String(x._id) === String(c.parent_id)
        );

        if (parent) {
          content =
            `<span class="mention">@${escapeHtml(parent.author || "")}</span> ` +
            content;
        }
      }

      html += `
      <li id="comment-${cid}" class="${hiddenClass}">
        <article class="comment-body">

          <footer class="comment-meta">
            <div class="comment-author vcard">
              <img src="${gravatar}" class="avatar avatar-50">
              <b class="fn">${safeAuthor}</b>
              <span class="says">says:</span>
            </div>

            <div class="comment-metadata">
              <time>${escapeHtml(c.created_at ? c.created_at.toLocaleString() : "")}</time>
            </div>

            ${!c.approved ? `
              <em class="comment-awaiting-moderation">
                Your comment is awaiting moderation.
              </em>
            ` : ""}
          </footer>

          <div class="comment-content">
            <p>${content}</p>
          </div>

          <div class="reply">
            <a class="comment-reply-link"
              data-commentid="${cid}"
              href="javascript:void(0)">
              Reply
            </a>
          </div>

          <div class="form-slot"
              data-commentid="${cid}">
          </div>

          ${renderComments(
            comments,
            c._id,
            emailCookie,
            state
          )}

        </article>
      </li>`;
    }

    html += parentId ? `</ol>` : `</ul>`;

    if (!parentId && state.index > 15) {
      html += `
        <div class="view-more-wrap">
          <button
            id="viewMoreComments"
            class="view-more-btn">
            View More Comments
          </button>
        </div>
      `;
    }

    return html;
  }

  /* ---------------------------
     LOAD COMMENTS
  ---------------------------- */
  app.get("/components/comment/load", async (req, reply) => {

    const postId = req.query.post_id;

    if (!postId || !ObjectId.isValid(postId)) {
      return reply.code(400).send("Invalid post ID");
    }

    const comments = await db()
      .collection("comments")
      .find({
        post_id: new ObjectId(postId)
      })
      .sort({ created_at: 1 })
      .toArray();

    const emailCookie =
      req.cookies?.comment_email || "";

    return reply
      .type("text/html")
      .send(
        renderComments(
          comments,
          null,
          emailCookie
        )
      );
  });

  /* ---------------------------
     SUBMIT COMMENT
  ---------------------------- */
  app.post("/components/comment/submit", async (req, reply) => {

    const {
      post_id,
      slug,
      url,
      title,
      parent_id = 0,
      author,
      email,
      comment
    } = req.body ?? {};

    if (
      !author ||
      !email ||
      !comment ||
      !slug
    ) {
      return reply
        .code(400)
        .send("Missing required fields");
    }

    const validParentId =
      parent_id && parent_id !== "0" && ObjectId.isValid(parent_id)
        ? new ObjectId(parent_id)
        : null;

    const posts =
      db().collection("posts");

    let post =
      await posts.findOne({ slug });

    if (!post) {

      const res =
        await posts.insertOne({
          title: title || slug,
          slug,
          created_at: new Date()
        });

      post = {
        _id: res.insertedId,
        title: title || slug,
        slug
      };
    }

    await db()
      .collection("comments")
      .insertOne({

        post_id: post._id,

        post_title:
          title || post.title || "",

        post_slug:
          post.slug || slug,

        parent_id: validParentId,

        author,
        email,

        content: comment,

        approved: true,

        created_at: new Date()
      });

    reply.setCookie(
      "comment_email",
      email,
      {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        maxAge:
          60 * 60 * 24 * 365
      }
    );

    return "success";
  });
}