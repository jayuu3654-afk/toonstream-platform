const { requireRole } = require("../helpers/role");
const { getDB } = require("../db");
const path = require("path");
const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getMessaging } = require("firebase-admin/messaging");

if (!getApps().length) {
    initializeApp({
        credential: cert(
            require(path.join(process.cwd(), "firebase-admin.json"))
        )
    });
}

module.exports = async function (fastify) {

    const db = getDB();
    const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
    const CHAT_ID = process.env.TELEGRAM_CHAT_ID;

    const collection = db.collection("push_tokens");
    async function sendTelegram({
        title,
        body,
        url,
        image,
        total,
        success,
        failed,
        deleted
    }) {
        if (!BOT_TOKEN || !CHAT_ID) {
            return;
        }

const caption = `
🎉 <b>Push Notification Sent Successfully</b>

<blockquote expandable>🎬 <b>${escape(title)}</b>

📝 ${escape(body)}</blockquote>

━━━━━━━━━━━━━━━━━━━━━━

🔗 <a href="${escape(url)}">🌐 Open Notification</a>

━━━━━━━━━━━━━━━━━━━━━━

📈 <b>Delivery Analytics</b>

👥 Total Users : <b>${total}</b>
✅ Delivered   : <b>${success}</b>
❌ Failed      : <b>${failed}</b>
🗑 Removed     : <b>${deleted}</b>

━━━━━━━━━━━━━━━━━━━━━━

🕒 ${new Date().toLocaleString()}

🤖 <i>Powered by ToonStream Push Service</i>
`;

        await fetch(
            `https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    chat_id: CHAT_ID,
                    photo: image,
                    caption,
                    parse_mode: "HTML"
                })
            }
        );
    }

    function escape(str = "") {
        return String(str)
            .replace(/&/g,"&amp;")
            .replace(/</g,"&lt;")
            .replace(/>/g,"&gt;");
    }

    fastify.post("/send", {
        preHandler: requireRole("admin")
    }, async (request, reply) => {

        try {

            const {
                title,
                body,
                url,
                image
            } = request.body || {};

            if (!title || !body || !url) {
                return reply.code(400).send({
                    success: false,
                    error: "title, body and url are required"
                });
            }

            const BASE_URL =
                process.env.SITE_URL ||
                "https://toon-stream.us";

            const ICON =
                `${BASE_URL}/public/img/favicon/android-icon-192x192.png`;

            const BADGE =
                "https://raw.githubusercontent.com/dovy/elusive-iconfont/refs/heads/master/dev/icons-svg/play-alt.svg";

            const IMAGE =
                image ||
                `${BASE_URL}/public/img/toonstream-no-image-found.png`;

            // =====================================================
            // Stats
            // =====================================================

            const total = await collection.countDocuments({});

            let success = 0;
            let failed = 0;
            let deleted = 0;

            console.log("============================================================");
            console.log("ToonStream Push Sender");
            console.log("============================================================");
            console.log(`Total Tokens : ${total}`);
            console.log("============================================================");

            const cursor = collection.find({});

            for await (const doc of cursor) {

                const token = doc.token;

                if (!token) {
                    continue;
                }

                try {

                    const message = {

                        token,

                        data: {
                            title: String(title),
                            body: String(body),
                            url: String(url),
                            icon: String(ICON),
                            badge: String(BADGE),
                            image: String(IMAGE)
                        },

                        webpush: {

                            headers: {
                                TTL: "86400",
                                Urgency: "high"
                            },

                            fcmOptions: {
                                link: url
                            }

                        }

                    };

                    // Debug payload
                    console.log("------------------------------------------------------------");
                    console.log(message.data);

                    const response = await getMessaging().send(message);

                    success++;

                    console.log(`✅ [${success}] ${response}`);

                } catch (e) {

                    failed++;

                    console.log(`❌ ${e.message}`);

                    const err = String(e.message || e);

                    if (
                        err.includes("registration-token-not-registered") ||
                        err.includes("Requested entity was not found") ||
                        err.includes("UNREGISTERED")
                    ) {

                        await collection.deleteOne({
                            _id: doc._id
                        });

                        deleted++;

                        console.log("🗑 Removed Invalid Token");
                    }

                }

            }

            console.log();
            console.log("============================================================");
            console.log("Finished");
            console.log("============================================================");
            console.log(`Success : ${success}`);
            console.log(`Failed  : ${failed}`);
            console.log(`Deleted : ${deleted}`);
            console.log("============================================================");
            try {
                await sendTelegram({
                    title,
                    body,
                    url,
                    image: IMAGE,
                    total,
                    success,
                    failed,
                    deleted
                });
            } catch (err) {
                console.error("Telegram Error:", err);
            }
            return reply.send({
                success: true,
                total,
                successCount: success,
                failedCount: failed,
                deletedCount: deleted
            });
        } catch (err) {

            console.error(err);

            return reply.code(500).send({
                success: false,
                error: err.message
            });

        }

    });

};