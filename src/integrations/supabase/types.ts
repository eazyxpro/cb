export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      analyses: {
        Row: {
          analysis_kind: string
          confidence: string | null
          confidence_score: number | null
          created_at: string
          id: string
          image_count: number
          image_fingerprints: string[] | null
          journal_notes: string | null
          matched_strategy_id: string | null
          mode: string | null
          outcome: string | null
          pair: string | null
          parent_analysis_id: string | null
          per_strategy_scores: Json | null
          pnl_amount: number | null
          pnl_currency: string | null
          request_hash: string | null
          result_json: Json
          user_id: string | null
          verdict: string
        }
        Insert: {
          analysis_kind?: string
          confidence?: string | null
          confidence_score?: number | null
          created_at?: string
          id?: string
          image_count?: number
          image_fingerprints?: string[] | null
          journal_notes?: string | null
          matched_strategy_id?: string | null
          mode?: string | null
          outcome?: string | null
          pair?: string | null
          parent_analysis_id?: string | null
          per_strategy_scores?: Json | null
          pnl_amount?: number | null
          pnl_currency?: string | null
          request_hash?: string | null
          result_json: Json
          user_id?: string | null
          verdict: string
        }
        Update: {
          analysis_kind?: string
          confidence?: string | null
          confidence_score?: number | null
          created_at?: string
          id?: string
          image_count?: number
          image_fingerprints?: string[] | null
          journal_notes?: string | null
          matched_strategy_id?: string | null
          mode?: string | null
          outcome?: string | null
          pair?: string | null
          parent_analysis_id?: string | null
          per_strategy_scores?: Json | null
          pnl_amount?: number | null
          pnl_currency?: string | null
          request_hash?: string | null
          result_json?: Json
          user_id?: string | null
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "analyses_matched_strategy_id_fkey"
            columns: ["matched_strategy_id"]
            isOneToOne: false
            referencedRelation: "strategies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analyses_parent_analysis_id_fkey"
            columns: ["parent_analysis_id"]
            isOneToOne: false
            referencedRelation: "analyses"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          id: string
          maintenance_mode: boolean
          publish_mode: boolean
          maintenance_access_mode: string
          trial_enabled: boolean
          trial_days: number
          trial_scan_limit_daily: number | null
          trial_scan_limit_total: number | null
          trial_picture_limit_daily: number | null
          reentry_access_trial: boolean
          reentry_access_pro: boolean
          reentry_access_elite: boolean
          reentry_access_admin: boolean
          mentor_note_access_trial: boolean
          mentor_note_access_pro: boolean
          mentor_note_access_elite: boolean
          mentor_note_access_admin: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          id?: string
          maintenance_mode?: boolean
          publish_mode?: boolean
          maintenance_access_mode?: string
          trial_enabled?: boolean
          trial_days?: number
          trial_scan_limit_daily?: number | null
          trial_scan_limit_total?: number | null
          trial_picture_limit_daily?: number | null
          reentry_access_trial?: boolean
          reentry_access_pro?: boolean
          reentry_access_elite?: boolean
          reentry_access_admin?: boolean
          mentor_note_access_trial?: boolean
          mentor_note_access_pro?: boolean
          mentor_note_access_elite?: boolean
          mentor_note_access_admin?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: string
          maintenance_mode?: boolean
          publish_mode?: boolean
          maintenance_access_mode?: string
          trial_enabled?: boolean
          trial_days?: number
          trial_scan_limit_daily?: number | null
          trial_scan_limit_total?: number | null
          trial_picture_limit_daily?: number | null
          reentry_access_trial?: boolean
          reentry_access_pro?: boolean
          reentry_access_elite?: boolean
          reentry_access_admin?: boolean
          mentor_note_access_trial?: boolean
          mentor_note_access_pro?: boolean
          mentor_note_access_elite?: boolean
          mentor_note_access_admin?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      market_news: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          impact: string
          kind: string
          published: boolean
          scheduled_for: string | null
          source_url: string | null
          summary: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          impact: string
          kind: string
          published?: boolean
          scheduled_for?: string | null
          source_url?: string | null
          summary: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          impact?: string
          kind?: string
          published?: boolean
          scheduled_for?: string | null
          source_url?: string | null
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          status: Database["public"]["Enums"]["approval_status"]
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          status?: Database["public"]["Enums"]["approval_status"]
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          status?: Database["public"]["Enums"]["approval_status"]
          updated_at?: string
        }
        Relationships: []
      }
      reviews: {
        Row: {
          avatar_url: string | null
          comment: string
          country_code: string | null
          created_at: string
          id: string
          name: string
        }
        Insert: {
          avatar_url?: string | null
          comment: string
          country_code?: string | null
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          avatar_url?: string | null
          comment?: string
          country_code?: string | null
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          created_at: string
          enabled: boolean
          fcm_token: string
          id: string
          last_seen_at: string
          platform: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          fcm_token: string
          id?: string
          last_seen_at?: string
          platform?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          fcm_token?: string
          id?: string
          last_seen_at?: string
          platform?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      strategies: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          enabled: boolean
          id: string
          name: string
          short_code: string | null
          updated_at: string
          weight: number
        }
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          enabled?: boolean
          id?: string
          name: string
          short_code?: string | null
          updated_at?: string
          weight?: number
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          enabled?: boolean
          id?: string
          name?: string
          short_code?: string | null
          updated_at?: string
          weight?: number
        }
        Relationships: []
      }
      strategy_documents: {
        Row: {
          created_at: string
          extracted_text: string | null
          id: string
          kind: string
          mime: string | null
          storage_path: string | null
          strategy_id: string
          title: string
        }
        Insert: {
          created_at?: string
          extracted_text?: string | null
          id?: string
          kind: string
          mime?: string | null
          storage_path?: string | null
          strategy_id: string
          title: string
        }
        Update: {
          created_at?: string
          extracted_text?: string | null
          id?: string
          kind?: string
          mime?: string | null
          storage_path?: string | null
          strategy_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "strategy_documents_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "strategies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_activity: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          id: string
          metadata: Json
          target_user_id: string | null
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          target_user_id?: string | null
        }
        Relationships: []
      }
      user_device_signals: {
        Row: {
          fingerprint_hash: string
          first_seen_at: string
          id: string
          ip_address: string | null
          last_seen_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          fingerprint_hash: string
          first_seen_at?: string
          id?: string
          ip_address?: string | null
          last_seen_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          fingerprint_hash?: string
          first_seen_at?: string
          id?: string
          ip_address?: string | null
          last_seen_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_approved: { Args: { _user_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "super_admin" | "admin" | "user"
      approval_status: "pending" | "approved" | "rejected" | "suspended"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["super_admin", "admin", "user"],
      approval_status: ["pending", "approved", "rejected", "suspended"],
    },
  },
} as const
