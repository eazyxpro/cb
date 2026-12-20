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
      ai_logs: {
        Row: {
          attempt: number
          created_at: string
          estimated_cost: number | null
          failure_reason: string | null
          id: string
          input_tokens: number | null
          model: string | null
          output_tokens: number | null
          provider: string | null
          purpose: string | null
          response_ms: number | null
          success: boolean
          user_id: string | null
        }
        Insert: {
          attempt?: number
          created_at?: string
          estimated_cost?: number | null
          failure_reason?: string | null
          id?: string
          input_tokens?: number | null
          model?: string | null
          output_tokens?: number | null
          provider?: string | null
          purpose?: string | null
          response_ms?: number | null
          success?: boolean
          user_id?: string | null
        }
        Update: {
          attempt?: number
          created_at?: string
          estimated_cost?: number | null
          failure_reason?: string | null
          id?: string
          input_tokens?: number | null
          model?: string | null
          output_tokens?: number | null
          provider?: string | null
          purpose?: string | null
          response_ms?: number | null
          success?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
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
      announcements: {
        Row: {
          active: boolean
          body: string
          created_at: string
          created_by: string | null
          description: string | null
          expires_at: string | null
          hidden: boolean
          id: string
          pinned: boolean
          priority: string
          scheduled_at: string | null
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          body?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          expires_at?: string | null
          hidden?: boolean
          id?: string
          pinned?: boolean
          priority?: string
          scheduled_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          body?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          expires_at?: string | null
          hidden?: boolean
          id?: string
          pinned?: boolean
          priority?: string
          scheduled_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          ai_providers: Json
          free_trial_signals_enabled: boolean
          gemini_api_key: string | null
          gemini_model: string | null
          id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          ai_providers?: Json
          free_trial_signals_enabled?: boolean
          gemini_api_key?: string | null
          gemini_model?: string | null
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ai_providers?: Json
          free_trial_signals_enabled?: boolean
          gemini_api_key?: string | null
          gemini_model?: string | null
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      broker_events: {
        Row: {
          broker_id: string | null
          created_at: string
          event_type: string
          id: string
        }
        Insert: {
          broker_id?: string | null
          created_at?: string
          event_type: string
          id?: string
        }
        Update: {
          broker_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
        }
        Relationships: []
      }
      market_news: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          impact: string | null
          kind: string | null
          published: boolean
          scheduled_for: string | null
          source_url: string | null
          summary: string | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          impact?: string | null
          kind?: string | null
          published?: boolean
          scheduled_for?: string | null
          source_url?: string | null
          summary?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          impact?: string | null
          kind?: string | null
          published?: boolean
          scheduled_for?: string | null
          source_url?: string | null
          summary?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_usd: number | null
          amount_zar: number | null
          created_at: string
          email: string | null
          id: string
          product_code: string
          provider: string
          provider_reference: string | null
          refund_terms_accepted_at: string | null
          status: string
          updated_at: string
          user_id: string | null
          verified_at: string | null
        }
        Insert: {
          amount_usd?: number | null
          amount_zar?: number | null
          created_at?: string
          email?: string | null
          id?: string
          product_code: string
          provider?: string
          provider_reference?: string | null
          refund_terms_accepted_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          verified_at?: string | null
        }
        Update: {
          amount_usd?: number | null
          amount_zar?: number | null
          created_at?: string
          email?: string | null
          id?: string
          product_code?: string
          provider?: string
          provider_reference?: string | null
          refund_terms_accepted_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          verified_at?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          has_unlimited_scans: boolean
          id: string
          manual_access_until: string | null
          plan: Database["public"]["Enums"]["member_plan"]
          plan_code: string
          retention_delete_after: string | null
          scans_used: number
          signals_access: boolean
          status: Database["public"]["Enums"]["approval_status"]
          subscription_expires_at: string | null
          subscription_status: string
          trial_ends_at: string | null
          trial_started_at: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          has_unlimited_scans?: boolean
          id: string
          manual_access_until?: string | null
          plan?: Database["public"]["Enums"]["member_plan"]
          plan_code?: string
          retention_delete_after?: string | null
          scans_used?: number
          signals_access?: boolean
          status?: Database["public"]["Enums"]["approval_status"]
          subscription_expires_at?: string | null
          subscription_status?: string
          trial_ends_at?: string | null
          trial_started_at?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          has_unlimited_scans?: boolean
          id?: string
          manual_access_until?: string | null
          plan?: Database["public"]["Enums"]["member_plan"]
          plan_code?: string
          retention_delete_after?: string | null
          scans_used?: number
          signals_access?: boolean
          status?: Database["public"]["Enums"]["approval_status"]
          subscription_expires_at?: string | null
          subscription_status?: string
          trial_ends_at?: string | null
          trial_started_at?: string | null
          updated_at?: string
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
      recommended_brokers: {
        Row: {
          created_at: string
          description: string | null
          enabled: boolean
          feature_1: string | null
          feature_2: string | null
          feature_3: string | null
          id: string
          logo_url: string | null
          name: string
          referral_code: string | null
          referral_url: string | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          feature_1?: string | null
          feature_2?: string | null
          feature_3?: string | null
          id?: string
          logo_url?: string | null
          name: string
          referral_code?: string | null
          referral_url?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          feature_1?: string | null
          feature_2?: string | null
          feature_3?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          referral_code?: string | null
          referral_url?: string | null
          sort_order?: number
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
      scan_entitlements: {
        Row: {
          active: boolean
          created_at: string
          email: string | null
          entitlement_type: string
          id: string
          scans_total: number
          scans_used: number
          updated_at: string
          user_id: string | null
          valid_until: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          email?: string | null
          entitlement_type?: string
          id?: string
          scans_total?: number
          scans_used?: number
          updated_at?: string
          user_id?: string | null
          valid_until?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string | null
          entitlement_type?: string
          id?: string
          scans_total?: number
          scans_used?: number
          updated_at?: string
          user_id?: string | null
          valid_until?: string | null
        }
        Relationships: []
      }
      security_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          metadata: Json
          user_id: string | null
        }
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json
          user_id?: string | null
        }
        Relationships: []
      }
      signal_updates: {
        Row: {
          analysis_json: Json | null
          created_at: string
          created_by: string | null
          id: string
          kind: string
          message: string | null
          signal_id: string
        }
        Insert: {
          analysis_json?: Json | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          message?: string | null
          signal_id: string
        }
        Update: {
          analysis_json?: Json | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          message?: string | null
          signal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_updates_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
        ]
      }
      signals: {
        Row: {
          analysis_json: Json | null
          audiences: string[]
          chart_url: string | null
          confidence: number | null
          created_at: string
          created_by: string | null
          entry: string | null
          id: string
          notes: string | null
          order_type: string
          pair: string
          published_at: string | null
          risk_note: string | null
          status: string
          stop_loss: string | null
          tp1: string | null
          tp2: string | null
          tp3: string | null
          updated_at: string
        }
        Insert: {
          analysis_json?: Json | null
          audiences?: string[]
          chart_url?: string | null
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          entry?: string | null
          id?: string
          notes?: string | null
          order_type?: string
          pair: string
          published_at?: string | null
          risk_note?: string | null
          status?: string
          stop_loss?: string | null
          tp1?: string | null
          tp2?: string | null
          tp3?: string | null
          updated_at?: string
        }
        Update: {
          analysis_json?: Json | null
          audiences?: string[]
          chart_url?: string | null
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          entry?: string | null
          id?: string
          notes?: string | null
          order_type?: string
          pair?: string
          published_at?: string | null
          risk_note?: string | null
          status?: string
          stop_loss?: string | null
          tp1?: string | null
          tp2?: string | null
          tp3?: string | null
          updated_at?: string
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
      strategy_intakes: {
        Row: {
          created_at: string
          extracted_text: string | null
          extraction_json: Json | null
          filename: string | null
          id: string
          mime: string | null
          status: string
          storage_path: string | null
          title: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          extracted_text?: string | null
          extraction_json?: Json | null
          filename?: string | null
          id?: string
          mime?: string | null
          status?: string
          storage_path?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          extracted_text?: string | null
          extraction_json?: Json | null
          filename?: string | null
          id?: string
          mime?: string | null
          status?: string
          storage_path?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      testimonial_reactions: {
        Row: {
          created_at: string
          id: string
          testimonial_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          testimonial_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          testimonial_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "testimonial_reactions_testimonial_id_fkey"
            columns: ["testimonial_id"]
            isOneToOne: false
            referencedRelation: "testimonials"
            referencedColumns: ["id"]
          },
        ]
      }
      testimonials: {
        Row: {
          comment: string | null
          country_code: string | null
          country_flag: string | null
          country_name: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          image_urls: string[]
          plan_label: string | null
          rating: number
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          user_id: string | null
        }
        Insert: {
          comment?: string | null
          country_code?: string | null
          country_flag?: string | null
          country_name?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          image_urls?: string[]
          plan_label?: string | null
          rating?: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          comment?: string | null
          country_code?: string | null
          country_flag?: string | null
          country_name?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          image_urls?: string[]
          plan_label?: string | null
          rating?: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string | null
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
          created_at: string
          fingerprint_hash: string
          id: string
          ip_address: string | null
          last_seen_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          fingerprint_hash: string
          id?: string
          ip_address?: string | null
          last_seen_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          fingerprint_hash?: string
          id?: string
          ip_address?: string | null
          last_seen_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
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
      member_plan: "free_trial" | "scanner" | "signals" | "pro" | "elite"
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
      member_plan: ["free_trial", "scanner", "signals", "pro", "elite"],
    },
  },
} as const
