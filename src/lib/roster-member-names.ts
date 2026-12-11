import { supabase } from "@/integrations/supabase/client";
import { pickDisplayName } from "@/lib/display-name";

export async function loadRosterMemberNames() {
  const { data } = await supabase.rpc("get_my_roster_member_names");
  return new Map((data ?? []).map((row) => [row.roster_id, pickDisplayName(row.display_name)]));
}
