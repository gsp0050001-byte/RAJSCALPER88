module.exports = ({ config }) => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON || (require('fs').existsSync('./google-services.json') ? './google-services.json' : undefined);
  if (googleServicesFile) {
    const file = JSON.parse(require('fs').readFileSync(googleServicesFile, 'utf8'));
    if (file.project_info?.project_id !== 'rajscalper88' ||
        !file.client?.some(c => c.client_info?.android_client_info?.package_name === config.android.package))
      throw new Error("Firebase project or Android package mismatch");
  }
  if (process.env.EAS_BUILD_PROFILE === "production" && process.env.EAS_BUILD === "true") {
    for (const name of ["EXPO_PUBLIC_SUPABASE_URL","EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY","GOOGLE_SERVICES_JSON","EXPO_PUBLIC_EAS_PROJECT_ID"]) {
      if (!process.env[name]) throw new Error("Missing production configuration: " + name);
    }
  }
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  const extra = projectId ? {...config.extra, eas:{...config.extra?.eas,projectId}} : config.extra;
  return {...config,extra,android:{...config.android,googleServicesFile}};
};
