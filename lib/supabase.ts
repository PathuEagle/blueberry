import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-key";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Cloud sync helper for Brigade academic data
export async function saveStudentDataToCloud(alpha: string, coursesData: any) {
  try {
    const { error } = await supabase
      .from("brigade_student_workspaces")
      .upsert({ alpha_id: alpha, courses: coursesData, updated_at: new Date().toISOString() }, { onConflict: "alpha_id" });

    if (error) throw error;
    return { success: true };
  } catch (err) {
    console.warn("Cloud sync offline or unconfigured, maintaining local persistence.", err);
    return { success: false, error: err instanceof Error ? err.message : "Sync failed" };
  }
}