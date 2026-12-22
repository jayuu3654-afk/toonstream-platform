import "dotenv/config";

const required = (key) => {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing ENV variable: ${key}`);
  }
  return value;
};

export default {
  siteName: "ToonStream",
  SITE_URL: required("SITE_URL"),
  API_URL: required("API_URL"),
  TELEGRAM: required("TELEGRAM"),
  EXTERNAL_LINK: required("EXTERNAL_LINK"),
};
