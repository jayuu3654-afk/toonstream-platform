const { ObjectId } = require("mongodb");
const { getDB } = require("../db");
const { requireRole } = require("../helpers/role");

module.exports = async function (fastify) {

    // Get History
    fastify.get("/link-replace", {
        preHandler: requireRole("admin")
    }, async (req, reply) => {
        try {
            const db = getDB();

            const data = await db
                .collection("link_replacements")
                .find({})
                .sort({ createdAt: -1 })
                .toArray();

            return {
                success: true,
                data
            };

        } catch (err) {
            console.error(err);

            reply.code(500);
            return {
                success: false,
                message: "Server Error"
            };
        }
    });
    
        fastify.post("/link-replace", {
            preHandler: requireRole("admin")
        }, async (req, reply) => {
            try {
                let { oldUrl, newUrl } = req.body;

                if (!oldUrl || !newUrl) {
                    return reply.code(400).send({
                        success: false,
                        message: "oldUrl and newUrl required"
                    });
                }

                oldUrl = oldUrl.trim();
                newUrl = newUrl.trim();

                const db = getDB();

                await db.collection("link_replacements").insertOne({
                    oldUrl,
                    newUrl,
                    createdAt: new Date()
                });

                let scanned = 0;
                let updated = 0;

                const collections = ["series", "movies"];

                function replaceDeep(obj) {
                    let changed = false;

                    function walk(value) {

                        if (typeof value === "string") {
                            if (value.includes(oldUrl)) {
                                changed = true;
                                return value.replaceAll(oldUrl, newUrl);
                            }
                            return value;
                        }

                        if (Array.isArray(value)) {
                            for (let i = 0; i < value.length; i++) {
                                value[i] = walk(value[i]);
                            }
                            return value;
                        }

                        if (
                            value &&
                            typeof value === "object"
                        ) {

                            // BSON values skip
                            if (
                                value instanceof Date ||
                                value._bsontype
                            ) {
                                return value;
                            }

                            for (const key of Object.keys(value)) {

                                if (key === "_id") continue;

                                value[key] = walk(value[key]);
                            }

                            return value;
                        }

                        return value;
                    }

                    walk(obj);

                    return changed;
                }

                for (const name of collections) {

                    const collection = db.collection(name);

                    const cursor = collection.find({});

                    while (await cursor.hasNext()) {

                        const doc = await cursor.next();

                        scanned++;

                        const changed = replaceDeep(doc);

                        if (!changed) continue;

                        const updateDoc = { ...doc };

                        delete updateDoc._id;

                        await collection.updateOne(
                            { _id: doc._id },
                            {
                                $set: updateDoc
                            }
                        );

                        updated++;
                    }
                }

                return {
                    success: true,
                    scanned,
                    updated
                };

            } catch (err) {
                console.error(err);

                return reply.code(500).send({
                    success: false,
                    message: err.message
                });
            }
        });

    // Delete One
    fastify.delete("/link-replace/:id", {
        preHandler: requireRole("admin")
    }, async (req, reply) => {
        try {

            const db = getDB();

            const result = await db
                .collection("link_replacements")
                .deleteOne({
                    _id: new ObjectId(req.params.id)
                });

            return {
                success: true,
                deleted: result.deletedCount
            };

        } catch (err) {
            console.error(err);

            reply.code(500);
            return {
                success: false,
                message: "Server Error"
            };
        }
    });

    // Clear History
    fastify.delete("/link-replace", {
        preHandler: requireRole("admin")
    }, async (req, reply) => {
        try {

            const db = getDB();

            const result = await db
                .collection("link_replacements")
                .deleteMany({});

            return {
                success: true,
                deleted: result.deletedCount
            };

        } catch (err) {
            console.error(err);

            reply.code(500);
            return {
                success: false,
                message: "Server Error"
            };
        }
    });

};