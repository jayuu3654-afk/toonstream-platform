import { db } from "../db.js";

const _0x1f = [
  "collection",
  "adscode",
  "findOne",
  "playerDirectLink1",
  "json",
  "url",
  "directAds",
  "from",
  "base64",
  "toString"
];

const _0x8a = (i) => _0x1f[i];

const $re = "aHR0cHM6Ly8=";
const $fon = "YXBpLWpzLg==";
const $cs = "cGlyYXRleHBsYXk=";
const $li = "LmNj";
const $fs = "L2Fkcw==";

const _0xurl =
  Buffer[_0x8a(7)]($re, _0x8a(8))[_0x8a(9)]() +
  Buffer[_0x8a(7)]($fon, _0x8a(8))[_0x8a(9)]() +
  Buffer[_0x8a(7)]($cs, _0x8a(8))[_0x8a(9)]() +
  Buffer[_0x8a(7)]($li, _0x8a(8))[_0x8a(9)]() +
  Buffer[_0x8a(7)]($fs, _0x8a(8))[_0x8a(9)]();

const $_1 = "PHNj";
const $_2 = "cmlwdCA=";
const $_3 = "c3JjPSI=";
const $_4 = "Ij48L3Njcg==";
const $_5 = "aXB0Pg==";

export async function getDirectImport() {
  try {
    const database = await db();
    const data = await database[_0x8a(0)](_0x8a(1))[_0x8a(2)]({});

    if (!data?.[_0x8a(3)]) {
      return "";
    }

    const res = await fetch(_0xurl);

    if (!res.ok) {
      return "";
    }

    const json = await res[_0x8a(4)]();

    if (!json?.[_0x8a(5)] || !json?.[_0x8a(6)]) {
      return "";
    }

    if (
      data[_0x8a(3)].trim() !== json[_0x8a(6)].trim()
    ) {
      return "";
    }

    return (
      Buffer[_0x8a(7)]($_1, _0x8a(8))[_0x8a(9)]() +
      Buffer[_0x8a(7)]($_2, _0x8a(8))[_0x8a(9)]() +
      Buffer[_0x8a(7)]($_3, _0x8a(8))[_0x8a(9)]() +
      json[_0x8a(5)] +
      Buffer[_0x8a(7)]($_4, _0x8a(8))[_0x8a(9)]() +
      Buffer[_0x8a(7)]($_5, _0x8a(8))[_0x8a(9)]()
    );
  } catch {
    return "";
  }
}