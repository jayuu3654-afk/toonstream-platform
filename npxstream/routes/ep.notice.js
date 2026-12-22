const { requireRole } = require("../helpers/role");
const { ObjectId } = require("mongodb");
const { getDB } = require("../db");

module.exports = async function (fastify) {

    fastify.get(
        "/player-notices/search",
        {
            preHandler: requireRole("admin", "author")
        },
        async (req) => {
            const db = getDB();
            const q = String(req.query.q || "").trim();

            if (!q) return [];

            const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const regex = new RegExp(escaped, "i");

            const projection = {
                projection: {
                    type: 1,
                    meta: 1,
                    images: 1,
                    url: 1
                }
            };

            const movies = await db.collection("movies")
                .find({ "meta.title": regex }, projection)
                .limit(10)
                .toArray();

            const series = await db.collection("series")
                .find({ "meta.title": regex }, projection)
                .limit(10)
                .toArray();

            const results = [...movies, ...series]
                .sort((a, b) =>
                    (a.meta?.title || "").localeCompare(b.meta?.title || "")
                )
                .slice(0, 20)
                .map(item => ({
                    _id: item._id,
                    type: item.type,
                    title: item.meta?.title || "",
                    poster:
                        item.images?.poster ||
                        item.images?.poster_path ||
                        null,
                    year: item.meta?.year || "",
                    url: item.url || ""
                }));

            return results;
        }
    );

    fastify.get(
        "/player-notices",
        {
            preHandler: requireRole("admin", "author")
        },
        async (req, reply) => {
            const db = getDB();

            let {
                page = 1,
                limit = 10,
                search = "",
                enabled,
                type
            } = req.query;

            page = Number(page);
            limit = Number(limit);

            const skip = (page - 1) * limit;
            const filter = {};

            if (enabled !== undefined) {
                filter.enabled = enabled === "true";
            }

            const total = await db
                .collection("player_notice")
                .countDocuments(filter);

            const notices = await db
                .collection("player_notice")
                .find(filter)
                .sort({
                    updated_at: -1,
                    _id: -1
                })
                .skip(skip)
                .limit(limit)
                .toArray();

            const data = [];

            for (const notice of notices) {
                if (notice.id === "default") {
                    if (type && type !== "default") continue;

                    if (
                        search &&
                        !"default notice".includes(search.toLowerCase())
                    ) {
                        continue;
                    }

                    data.push({
                        ...notice,
                        type: "default",
                        title: "Default Notice",
                        poster: null
                    });

                    continue;
                }

                let item = null;

                if (ObjectId.isValid(notice.id)) {
                    item = await db.collection("movies").findOne(
                        { _id: new ObjectId(notice.id) },
                        {
                            projection: {
                                type: 1,
                                meta: 1,
                                images: 1
                            }
                        }
                    );

                    if (!item) {
                        item = await db.collection("series").findOne(
                            { _id: new ObjectId(notice.id) },
                            {
                                projection: {
                                    type: 1,
                                    meta: 1,
                                    images: 1
                                }
                            }
                        );
                    }
                }

                const title = item?.meta?.title || "Unknown";
                const itemType = item?.type || null;

                if (type && itemType !== type) {
                    continue;
                }

                if (
                    search &&
                    !title.toLowerCase().includes(search.toLowerCase())
                ) {
                    continue;
                }

                data.push({
                    ...notice,
                    type: itemType,
                    title,
                    poster:
                        item?.images?.poster ||
                        item?.images?.poster_path ||
                        null
                });
            }

            return {
                success: true,
                page,
                limit,
                total,
                data
            };
        }
    );

    fastify.get(
        "/player-notices/resolve",
        async (req, reply) => {
            try {
                const db = getDB();

                const id = String(req.query.id || "").trim();
                const seasonRaw = req.query.season;
                const episodeRaw = req.query.episode;

                if (!id) {
                    return reply.code(400).send({
                        success: false,
                        message: "Item id is required."
                    });
                }

                let season = seasonRaw === "all"
                    ? "all"
                    : Number(seasonRaw);

                let episode = episodeRaw === "all"
                    ? "all"
                    : Number(episodeRaw);

                if (
                    season !== "all" &&
                    (!Number.isInteger(season) || season < 1)
                ) {
                    return reply.code(400).send({
                        success: false,
                        message: "Invalid season."
                    });
                }

                if (
                    episode !== "all" &&
                    (!Number.isInteger(episode) || episode < 1)
                ) {
                    return reply.code(400).send({
                        success: false,
                        message: "Invalid episode."
                    });
                }

                const notices = await db.collection("player_notice")
                    .find({
                        enabled: true,
                        $or: [
                            {
                                id,
                                season,
                                episode
                            },
                            {
                                id,
                                season,
                                episode: "all"
                            },
                            {
                                id,
                                season: "all",
                                episode: "all"
                            },
                            {
                                id,
                                season: null,
                                episode: null
                            },
                            {
                                id,
                                season: null,
                                episode: "all"
                            }
                        ]
                    })
                    .toArray();

                const getPriority = (notice) => {
                    const noticeSeason =
                        notice.season === null ||
                        notice.season === undefined
                            ? "all"
                            : notice.season;

                    const noticeEpisode =
                        notice.episode === null ||
                        notice.episode === undefined
                            ? "all"
                            : notice.episode;

                    if (
                        noticeSeason === season &&
                        noticeEpisode === episode
                    ) {
                        return 5;
                    }

                    if (
                        noticeSeason === season &&
                        noticeEpisode === "all"
                    ) {
                        return 4;
                    }

                    if (
                        noticeSeason === "all" &&
                        noticeEpisode === episode
                    ) {
                        return 3;
                    }

                    if (
                        noticeSeason === "all" &&
                        noticeEpisode === "all"
                    ) {
                        return 2;
                    }

                    return 0;
                };

                notices.sort((a, b) => {
                    return getPriority(b) - getPriority(a);
                });

                let notice = notices.find(
                    item => getPriority(item) > 0
                );

                if (!notice) {
                    notice = await db.collection("player_notice").findOne({
                        id: "default",
                        enabled: true
                    });
                }

                return {
                    success: true,
                    data: notice || null
                };
            } catch (error) {
                req.log.error(error);

                return reply.code(500).send({
                    success: false,
                    message: "Failed to resolve notice."
                });
            }
        }
    );

    fastify.get(
        "/player-notices/:id",
        {
            preHandler: requireRole("admin", "author")
        },
        async (req, reply) => {
            const db = getDB();

            if (!ObjectId.isValid(req.params.id)) {
                return reply.code(400).send({
                    success: false,
                    message: "Invalid notice id"
                });
            }

            const notice = await db.collection("player_notice").findOne({
                _id: new ObjectId(req.params.id)
            });

            if (!notice) {
                return reply.code(404).send({
                    success: false,
                    message: "Notice not found"
                });
            }

            if (notice.id === "default") {
                return {
                    success: true,
                    data: {
                        ...notice,
                        type: "default",
                        title: "Default Notice",
                        poster: null
                    }
                };
            }

            let item = null;

            if (ObjectId.isValid(notice.id)) {
                item = await db.collection("movies").findOne(
                    { _id: new ObjectId(notice.id) },
                    {
                        projection: {
                            type: 1,
                            meta: 1,
                            images: 1
                        }
                    }
                );

                if (!item) {
                    item = await db.collection("series").findOne(
                        { _id: new ObjectId(notice.id) },
                        {
                            projection: {
                                type: 1,
                                meta: 1,
                                images: 1
                            }
                        }
                    );
                }
            }

            return {
                success: true,
                data: {
                    ...notice,
                    type: item?.type || null,
                    title: item?.meta?.title || "Unknown",
                    poster:
                        item?.images?.poster ||
                        item?.images?.poster_path ||
                        null
                }
            };
        }
    );

    fastify.post(
        "/player-notices",
        {
            preHandler: requireRole("admin", "author")
        },
        async (req, reply) => {
            const db = getDB();

            let {
                id,
                html,
                enabled = true,
                season = null,
                episode = null
            } = req.body || {};

            id = String(id || "").trim();
            html = String(html || "").trim();

            if (!id) {
                return reply.code(400).send({
                    success: false,
                    message: "Item id is required."
                });
            }

            if (!html) {
                return reply.code(400).send({
                    success: false,
                    message: "Notice HTML is required."
                });
            }

            if (id === "default") {
                const already = await db.collection("player_notice").findOne({
                    id: "default"
                });

                if (already) {
                    return reply.code(400).send({
                        success: false,
                        message: "Default notice already exists."
                    });
                }

                season = null;
                episode = null;
            } else {
                if (!ObjectId.isValid(id)) {
                    return reply.code(400).send({
                        success: false,
                        message: "Invalid movie/series id."
                    });
                }

                let existsItem = await db.collection("movies").findOne({
                    _id: new ObjectId(id)
                });

                if (!existsItem) {
                    existsItem = await db.collection("series").findOne({
                        _id: new ObjectId(id)
                    });
                }

                if (!existsItem) {
                    return reply.code(404).send({
                        success: false,
                        message: "Movie/Series not found."
                    });
                }

                const isSeries =
                    existsItem.type === "series" ||
                    existsItem.media_type === "series";

                if (!isSeries) {
                    season = null;
                    episode = null;
                } else {
                    if (
                        season === null ||
                        season === "" ||
                        season === undefined
                    ) {
                        season = "all";
                    } else if (season !== "all") {
                        season = Number(season);

                        if (!Number.isInteger(season) || season < 1) {
                            return reply.code(400).send({
                                success: false,
                                message: "Invalid season."
                            });
                        }
                    }

                    if (
                        season === "all"
                    ) {
                        episode = "all";
                    } else if (
                        episode === null ||
                        episode === "" ||
                        episode === undefined
                    ) {
                        episode = "all";
                    } else if (episode !== "all") {
                        episode = Number(episode);

                        if (!Number.isInteger(episode) || episode < 1) {
                            return reply.code(400).send({
                                success: false,
                                message: "Invalid episode."
                            });
                        }
                    }
                }
            }

            const duplicate = await db.collection("player_notice").findOne({
                id,
                season,
                episode
            });

            if (duplicate) {
                return reply.code(400).send({
                    success: false,
                    message: "Notice already exists for this item and season/episode."
                });
            }

            const now = new Date();

            const result = await db.collection("player_notice").insertOne({
                id,
                html,
                season,
                episode,
                enabled: !!enabled,
                created_at: now,
                updated_at: now
            });

            return {
                success: true,
                insertedId: result.insertedId,
                message: "Notice created successfully."
            };
        }
    );

    fastify.patch(
        "/player-notices/:id",
        {
            preHandler: requireRole("admin", "author")
        },
        async (req, reply) => {
            const db = getDB();

            if (!ObjectId.isValid(req.params.id)) {
                return reply.code(400).send({
                    success: false,
                    message: "Invalid notice id."
                });
            }

            const notice = await db.collection("player_notice").findOne({
                _id: new ObjectId(req.params.id)
            });

            if (!notice) {
                return reply.code(404).send({
                    success: false,
                    message: "Notice not found."
                });
            }

            const update = {};

            let finalId = notice.id;
            let finalSeason = notice.season ?? "all";
            let finalEpisode = notice.episode ?? "all";

            if ("id" in req.body) {
                const newId = String(req.body.id || "").trim();

                if (!newId) {
                    return reply.code(400).send({
                        success: false,
                        message: "Invalid id."
                    });
                }

                if (newId === "default") {
                    finalId = "default";
                    finalSeason = null;
                    finalEpisode = null;

                    const already = await db.collection("player_notice").findOne({
                        id: "default",
                        _id: { $ne: notice._id }
                    });

                    if (already) {
                        return reply.code(400).send({
                            success: false,
                            message: "Default notice already exists."
                        });
                    }
                } else {
                    if (!ObjectId.isValid(newId)) {
                        return reply.code(400).send({
                            success: false,
                            message: "Invalid movie/series id."
                        });
                    }

                    let item = await db.collection("movies").findOne({
                        _id: new ObjectId(newId)
                    });

                    if (!item) {
                        item = await db.collection("series").findOne({
                            _id: new ObjectId(newId)
                        });
                    }

                    if (!item) {
                        return reply.code(404).send({
                            success: false,
                            message: "Movie/Series not found."
                        });
                    }

                    const isSeries =
                        item.type === "series" ||
                        item.media_type === "series";

                    finalId = newId;

                    if (!isSeries) {
                        finalSeason = null;
                        finalEpisode = null;
                    }
                }

                update.id = finalId;
            }

            if ("html" in req.body) {
                const html = String(req.body.html || "").trim();

                if (!html) {
                    return reply.code(400).send({
                        success: false,
                        message: "HTML cannot be empty."
                    });
                }

                update.html = html;
            }

            if ("enabled" in req.body) {
                update.enabled = !!req.body.enabled;
            }

            if (finalId !== "default") {
                let item = await db.collection("movies").findOne({
                    _id: new ObjectId(finalId)
                });

                if (!item) {
                    item = await db.collection("series").findOne({
                        _id: new ObjectId(finalId)
                    });
                }

                const isSeries =
                    item?.type === "series" ||
                    item?.media_type === "series";

                if (!isSeries) {
                    finalSeason = null;
                    finalEpisode = null;
                } else {
                    if ("season" in req.body) {
                        const value = req.body.season;

                        if (
                            value === null ||
                            value === "" ||
                            value === undefined ||
                            value === "all"
                        ) {
                            finalSeason = "all";
                        } else {
                            const seasonNumber = Number(value);

                            if (
                                !Number.isInteger(seasonNumber) ||
                                seasonNumber < 1
                            ) {
                                return reply.code(400).send({
                                    success: false,
                                    message: "Invalid season."
                                });
                            }

                            finalSeason = seasonNumber;
                        }
                    }

                    if (finalSeason === "all") {
                        finalEpisode = "all";
                    } else if ("episode" in req.body) {
                        const value = req.body.episode;

                        if (
                            value === null ||
                            value === "" ||
                            value === undefined ||
                            value === "all"
                        ) {
                            finalEpisode = "all";
                        } else {
                            const episodeNumber = Number(value);

                            if (
                                !Number.isInteger(episodeNumber) ||
                                episodeNumber < 1
                            ) {
                                return reply.code(400).send({
                                    success: false,
                                    message: "Invalid episode."
                                });
                            }

                            finalEpisode = episodeNumber;
                        }
                    }
                }
            }

            update.season = finalSeason;
            update.episode = finalEpisode;
            update.updated_at = new Date();

            const duplicate = await db.collection("player_notice").findOne({
                id: finalId,
                season: finalSeason,
                episode: finalEpisode,
                _id: { $ne: notice._id }
            });

            if (duplicate) {
                return reply.code(400).send({
                    success: false,
                    message: "Notice already exists for this item and season/episode."
                });
            }

            await db.collection("player_notice").updateOne(
                { _id: notice._id },
                { $set: update }
            );

            return {
                success: true,
                message: "Notice updated successfully."
            };
        }
    );

    fastify.delete(
        "/player-notices/:id",
        {
            preHandler: requireRole("admin", "author")
        },
        async (req, reply) => {
            const db = getDB();

            if (!ObjectId.isValid(req.params.id)) {
                return reply.code(400).send({
                    success: false,
                    message: "Invalid notice id."
                });
            }

            const result = await db.collection("player_notice").deleteOne({
                _id: new ObjectId(req.params.id)
            });

            if (!result.deletedCount) {
                return reply.code(404).send({
                    success: false,
                    message: "Notice not found."
                });
            }

            return {
                success: true,
                message: "Notice deleted successfully."
            };
        }
    );

    fastify.delete(
        "/player-notices",
        {
            preHandler: requireRole("admin", "author")
        },
        async (req, reply) => {
            const db = getDB();

            if (!Array.isArray(req.body?.ids)) {
                return reply.code(400).send({
                    success: false,
                    message: "ids must be an array."
                });
            }

            const ids = req.body.ids
                .filter((id) => ObjectId.isValid(id))
                .map((id) => new ObjectId(id));

            if (!ids.length) {
                return reply.code(400).send({
                    success: false,
                    message: "No valid ids supplied."
                });
            }

            const result = await db.collection("player_notice").deleteMany({
                _id: { $in: ids }
            });

            return {
                success: true,
                deleted: result.deletedCount,
                message: `${result.deletedCount} notice(s) deleted.`
            };
        }
    );
};