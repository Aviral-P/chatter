export type Profile = {
  id: string;
  email: string | null;
  username: string;
  display_name: string;
  avatar_url: string | null;
  last_seen_at?: string | null;
};

export type Conversation = {
  id: string;
  type: "direct" | "group";
  name: string | null;
  created_by?: string | null;
  created_at: string;
  other_user_id?: string | null;
  last_message?: Message | null;
};

export type MessageMediaFields = {
  media_path?: string | null;
  signed_media_url?: string | null;
};

export type Message = MessageMediaFields & {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  media_url: string | null;
  media_type: string | null;
  deleted_for_everyone: boolean;
  is_system?: boolean;
  reply_to_id?: string | null;
  edited_at?: string | null;
  forwarded_from?: string | null;
  created_at: string;
  sender?: Profile;
};

export type Friendship = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted" | "declined" | "blocked";
  created_at: string;
  requester?: Profile;
  addressee?: Profile;
};