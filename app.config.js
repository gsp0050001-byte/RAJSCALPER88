module.exports = ({ config }) => {
  if (process.env.EAS_BUILD_PROFILE === "production" && process.env.EAS_BUILD === "true") {
    for (const name of ["EXPO_PUBLIC_SUPABASE_URL","EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY","GOOGLE_SERVICES_JSON"]) {
      if (!process.env[name]) throw new Error("Missing production configuration: " + name);
    }
  }
  return {...config,android:{...config.android,googleServicesFile:process.env.GOOGLE_SERVICES_JSON}};
};
