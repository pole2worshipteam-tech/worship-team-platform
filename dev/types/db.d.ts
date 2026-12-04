// 자동으로 만든 파일 — 고치지 말고 dev/types/gen-db-types.mjs를 다시 돌려요 (migration을 바꿀 때마다)
// 표 93개 · 바깥 키 153개 · 뷰 3개 · 함수 153개
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      activity_days: {
        Row: {
          meeting_id: string
          kind: string
          start_time: string | null
          end_time: string | null
          cancelled: boolean
          status: string | null
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          meeting_id: string
          kind: string
          start_time?: string | null
          end_time?: string | null
          cancelled?: boolean
          status?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          meeting_id?: string
          kind?: string
          start_time?: string | null
          end_time?: string | null
          cancelled?: boolean
          status?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "activity_days_kind_fkey"; columns: ["kind"]; isOneToOne: false; referencedRelation: "activity_types"; referencedColumns: ["code"] },
          { foreignKeyName: "activity_days_meeting_id_fkey"; columns: ["meeting_id"]; isOneToOne: false; referencedRelation: "team_meetings"; referencedColumns: ["id"] },
          { foreignKeyName: "activity_days_updated_by_fkey"; columns: ["updated_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      activity_types: {
        Row: {
          code: string
          name: string
          short: string | null
          offset_days: number
          rule: Json
          target: string
          has_status: boolean
          asks_response: boolean
          serve_required: boolean
          streak: boolean
          self_report: boolean
          time_vote: boolean
          sort_order: number
          active: boolean
          created_at: string
          start_time: string | null
          end_time: string | null
        }
        Insert: {
          code: string
          name: string
          short?: string | null
          offset_days?: number
          rule?: Json
          target?: string
          has_status?: boolean
          asks_response?: boolean
          serve_required?: boolean
          streak?: boolean
          self_report?: boolean
          time_vote?: boolean
          sort_order?: number
          active?: boolean
          created_at?: string
          start_time?: string | null
          end_time?: string | null
        }
        Update: {
          code?: string
          name?: string
          short?: string | null
          offset_days?: number
          rule?: Json
          target?: string
          has_status?: boolean
          asks_response?: boolean
          serve_required?: boolean
          streak?: boolean
          self_report?: boolean
          time_vote?: boolean
          sort_order?: number
          active?: boolean
          created_at?: string
          start_time?: string | null
          end_time?: string | null
        }
        Relationships: []
      }
      alumni: {
        Row: {
          id: number
          name: string
          main_position: string | null
          joined_at: string | null
          left_at: string
          reason: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: number
          name: string
          main_position?: string | null
          joined_at?: string | null
          left_at?: string
          reason?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: number
          name?: string
          main_position?: string | null
          joined_at?: string | null
          left_at?: string
          reason?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "alumni_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "alumni_main_position_fkey"; columns: ["main_position"]; isOneToOne: false; referencedRelation: "positions"; referencedColumns: ["code"] },
        ]
      }
      applications: {
        Row: {
          id: string
          name: string
          phone: string
          email: string
          applied_position: string
          experience: string | null
          motivation: string | null
          privacy_agreed: boolean
          pledge_version_id: number | null
          pledge_title: string | null
          pledge_content: string | null
          pledged_at: string | null
          admin_memo: string | null
          reviewed_at: string | null
          user_id: string | null
          created_at: string
          stage: string
          closed_reason: string | null
          closed_from: string | null
          q_practice: boolean
          q_sunday: boolean
          q_group: boolean
          small_group: string | null
          goal: string | null
          interview_at: string | null
          interview_place: string | null
          interview_result: string | null
          interview_condition: string | null
          trainee_start: string | null
          converted_at: string | null
          stage_changed_at: string
          gender: string | null
          cohort: number | null
          birth_date: string | null
          posting_id: string | null
          stage_id: string | null
          answers: Json
          cancel_code: string | null
          cancel_hash: string | null
          cancel_fails: number
        }
        Insert: {
          id?: string
          name: string
          phone: string
          email: string
          applied_position: string
          experience?: string | null
          motivation?: string | null
          privacy_agreed: boolean
          pledge_version_id?: number | null
          pledge_title?: string | null
          pledge_content?: string | null
          pledged_at?: string | null
          admin_memo?: string | null
          reviewed_at?: string | null
          user_id?: string | null
          created_at?: string
          stage?: string
          closed_reason?: string | null
          closed_from?: string | null
          q_practice?: boolean
          q_sunday?: boolean
          q_group?: boolean
          small_group?: string | null
          goal?: string | null
          interview_at?: string | null
          interview_place?: string | null
          interview_result?: string | null
          interview_condition?: string | null
          trainee_start?: string | null
          converted_at?: string | null
          stage_changed_at?: string
          gender?: string | null
          cohort?: number | null
          birth_date?: string | null
          posting_id?: string | null
          stage_id?: string | null
          answers?: Json
          cancel_code?: string | null
          cancel_hash?: string | null
          cancel_fails?: number
        }
        Update: {
          id?: string
          name?: string
          phone?: string
          email?: string
          applied_position?: string
          experience?: string | null
          motivation?: string | null
          privacy_agreed?: boolean
          pledge_version_id?: number | null
          pledge_title?: string | null
          pledge_content?: string | null
          pledged_at?: string | null
          admin_memo?: string | null
          reviewed_at?: string | null
          user_id?: string | null
          created_at?: string
          stage?: string
          closed_reason?: string | null
          closed_from?: string | null
          q_practice?: boolean
          q_sunday?: boolean
          q_group?: boolean
          small_group?: string | null
          goal?: string | null
          interview_at?: string | null
          interview_place?: string | null
          interview_result?: string | null
          interview_condition?: string | null
          trainee_start?: string | null
          converted_at?: string | null
          stage_changed_at?: string
          gender?: string | null
          cohort?: number | null
          birth_date?: string | null
          posting_id?: string | null
          stage_id?: string | null
          answers?: Json
          cancel_code?: string | null
          cancel_hash?: string | null
          cancel_fails?: number
        }
        Relationships: [
          { foreignKeyName: "applications_applied_position_fkey"; columns: ["applied_position"]; isOneToOne: false; referencedRelation: "positions"; referencedColumns: ["code"] },
          { foreignKeyName: "applications_pledge_version_id_fkey"; columns: ["pledge_version_id"]; isOneToOne: false; referencedRelation: "pledge_versions"; referencedColumns: ["id"] },
          { foreignKeyName: "applications_posting_id_fkey"; columns: ["posting_id"]; isOneToOne: false; referencedRelation: "postings"; referencedColumns: ["id"] },
          { foreignKeyName: "applications_stage_id_fkey"; columns: ["stage_id"]; isOneToOne: false; referencedRelation: "posting_stages"; referencedColumns: ["id"] },
        ]
      }
      applied_meta: {
        Row: {
          service_id: string
          notified_at: string | null
          edited_at: string | null
          edited_by: string | null
        }
        Insert: {
          service_id: string
          notified_at?: string | null
          edited_at?: string | null
          edited_by?: string | null
        }
        Update: {
          service_id?: string
          notified_at?: string | null
          edited_at?: string | null
          edited_by?: string | null
        }
        Relationships: [
          { foreignKeyName: "applied_meta_service_id_fkey"; columns: ["service_id"]; isOneToOne: true; referencedRelation: "services"; referencedColumns: ["id"] },
        ]
      }
      applied_songs: {
        Row: {
          id: number
          service_id: string
          ord: number
          title: string
          key: string | null
          note: string | null
          images: string[]
          created_by: string | null
          created_at: string
          updated_at: string
          norm: string | null
          bpm: number | null
          meter: string | null
        }
        Insert: {
          id?: number
          service_id: string
          ord?: number
          title: string
          key?: string | null
          note?: string | null
          images: string[]
          created_by?: string | null
          created_at?: string
          updated_at?: string
          norm?: string | null
          bpm?: number | null
          meter?: string | null
        }
        Update: {
          id?: number
          service_id?: string
          ord?: number
          title?: string
          key?: string | null
          note?: string | null
          images?: string[]
          created_by?: string | null
          created_at?: string
          updated_at?: string
          norm?: string | null
          bpm?: number | null
          meter?: string | null
        }
        Relationships: [
          { foreignKeyName: "applied_songs_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "applied_songs_service_id_fkey"; columns: ["service_id"]; isOneToOne: false; referencedRelation: "services"; referencedColumns: ["id"] },
        ]
      }
      assignments: {
        Row: {
          id: string
          service_id: string
          position_code: string
          slot: number
          member_id: string | null
          is_singer_leader: boolean
          is_band_master: boolean
          former_name: string | null
          guest_id: string | null
          is_guest: boolean
          recommended: boolean
        }
        Insert: {
          id?: string
          service_id: string
          position_code: string
          slot?: number
          member_id?: string | null
          is_singer_leader?: boolean
          is_band_master?: boolean
          former_name?: string | null
          guest_id?: string | null
          is_guest?: boolean
          recommended?: boolean
        }
        Update: {
          id?: string
          service_id?: string
          position_code?: string
          slot?: number
          member_id?: string | null
          is_singer_leader?: boolean
          is_band_master?: boolean
          former_name?: string | null
          guest_id?: string | null
          is_guest?: boolean
          recommended?: boolean
        }
        Relationships: [
          { foreignKeyName: "assignments_guest_id_fkey"; columns: ["guest_id"]; isOneToOne: false; referencedRelation: "guests"; referencedColumns: ["id"] },
          { foreignKeyName: "assignments_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "assignments_position_code_fkey"; columns: ["position_code"]; isOneToOne: false; referencedRelation: "positions"; referencedColumns: ["code"] },
          { foreignKeyName: "assignments_service_id_fkey"; columns: ["service_id"]; isOneToOne: false; referencedRelation: "services"; referencedColumns: ["id"] },
        ]
      }
      attendance: {
        Row: {
          meeting_id: string
          member_id: string
          status: string
          memo: string | null
          kind: string
          updated_by: string | null
          updated_at: string
          reason_tag: string | null
          reason: string | null
          self_reported_at: string | null
        }
        Insert: {
          meeting_id: string
          member_id: string
          status: string
          memo?: string | null
          kind?: string
          updated_by?: string | null
          updated_at?: string
          reason_tag?: string | null
          reason?: string | null
          self_reported_at?: string | null
        }
        Update: {
          meeting_id?: string
          member_id?: string
          status?: string
          memo?: string | null
          kind?: string
          updated_by?: string | null
          updated_at?: string
          reason_tag?: string | null
          reason?: string | null
          self_reported_at?: string | null
        }
        Relationships: [
          { foreignKeyName: "attendance_kind_fkey"; columns: ["kind"]; isOneToOne: false; referencedRelation: "activity_types"; referencedColumns: ["code"] },
          { foreignKeyName: "attendance_meeting_id_fkey"; columns: ["meeting_id"]; isOneToOne: false; referencedRelation: "team_meetings"; referencedColumns: ["id"] },
          { foreignKeyName: "attendance_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "attendance_updated_by_fkey"; columns: ["updated_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      audit_log: {
        Row: {
          id: number
          at: string
          actor: string | null
          actor_name: string | null
          tbl: string
          op: string
          row_key: Json
          member_ref: string | null
          app_ref: string | null
          label: string | null
          old_row: Json | null
          new_row: Json | null
          changed: string[] | null
          restored_at: string | null
          restored_by: string | null
        }
        Insert: {
          id?: number
          at?: string
          actor?: string | null
          actor_name?: string | null
          tbl: string
          op: string
          row_key?: Json
          member_ref?: string | null
          app_ref?: string | null
          label?: string | null
          old_row?: Json | null
          new_row?: Json | null
          changed?: string[] | null
          restored_at?: string | null
          restored_by?: string | null
        }
        Update: {
          id?: number
          at?: string
          actor?: string | null
          actor_name?: string | null
          tbl?: string
          op?: string
          row_key?: Json
          member_ref?: string | null
          app_ref?: string | null
          label?: string | null
          old_row?: Json | null
          new_row?: Json | null
          changed?: string[] | null
          restored_at?: string | null
          restored_by?: string | null
        }
        Relationships: []
      }
      availability: {
        Row: {
          member_id: string
          date: string
          kind: string
          available: boolean
          note: string | null
          updated_at: string
          maybe: boolean
          reason_tag: string | null
          reason: string | null
        }
        Insert: {
          member_id: string
          date: string
          kind: string
          available: boolean
          note?: string | null
          updated_at?: string
          maybe?: boolean
          reason_tag?: string | null
          reason?: string | null
        }
        Update: {
          member_id?: string
          date?: string
          kind?: string
          available?: boolean
          note?: string | null
          updated_at?: string
          maybe?: boolean
          reason_tag?: string | null
          reason?: string | null
        }
        Relationships: [
          { foreignKeyName: "availability_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      availability_months: {
        Row: {
          month: string
          deadline: string | null
          is_open: boolean
          created_at: string
        }
        Insert: {
          month: string
          deadline?: string | null
          is_open?: boolean
          created_at?: string
        }
        Update: {
          month?: string
          deadline?: string | null
          is_open?: boolean
          created_at?: string
        }
        Relationships: []
      }
      availability_notes: {
        Row: {
          member_id: string
          month: string
          note: string
          updated_at: string
        }
        Insert: {
          member_id: string
          month: string
          note: string
          updated_at?: string
        }
        Update: {
          member_id?: string
          month?: string
          note?: string
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "availability_notes_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      backup_books: {
        Row: {
          id: number
          label: string
          path: string
          pages: number
          size_bytes: number | null
          topics: Json
          active: boolean
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: number
          label: string
          path: string
          pages: number
          size_bytes?: number | null
          topics?: Json
          active?: boolean
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: number
          label?: string
          path?: string
          pages?: number
          size_bytes?: number | null
          topics?: Json
          active?: boolean
          created_by?: string | null
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "backup_books_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      backup_bpm: {
        Row: {
          code: string
          bpm: number
          meter: string
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          code: string
          bpm: number
          meter?: string
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          bpm?: number
          meter?: string
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      backup_live: {
        Row: {
          id: number
          active: boolean
          leader_id: string | null
          candidates: number[]
          now_ref: string | null
          next_ref: string | null
          seq: number
          started_at: string | null
          updated_at: string
          service_id: string | null
          pub_candidates: number[]
          confirmed_at: string | null
          confirmed_by: string | null
          pub_ver: number
          notified_ver: number
          pub_changes: Json | null
        }
        Insert: {
          id?: number
          active?: boolean
          leader_id?: string | null
          candidates?: number[]
          now_ref?: string | null
          next_ref?: string | null
          seq?: number
          started_at?: string | null
          updated_at?: string
          service_id?: string | null
          pub_candidates?: number[]
          confirmed_at?: string | null
          confirmed_by?: string | null
          pub_ver?: number
          notified_ver?: number
          pub_changes?: Json | null
        }
        Update: {
          id?: number
          active?: boolean
          leader_id?: string | null
          candidates?: number[]
          now_ref?: string | null
          next_ref?: string | null
          seq?: number
          started_at?: string | null
          updated_at?: string
          service_id?: string | null
          pub_candidates?: number[]
          confirmed_at?: string | null
          confirmed_by?: string | null
          pub_ver?: number
          notified_ver?: number
          pub_changes?: Json | null
        }
        Relationships: [
          { foreignKeyName: "backup_live_confirmed_by_fkey"; columns: ["confirmed_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "backup_live_leader_id_fkey"; columns: ["leader_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "backup_live_service_id_fkey"; columns: ["service_id"]; isOneToOne: false; referencedRelation: "services"; referencedColumns: ["id"] },
        ]
      }
      backup_log: {
        Row: {
          id: number
          at: string
          ok: boolean
          size_bytes: number | null
          note: string | null
          kind: string
          counts: Json | null
          files: number | null
          artifact: string | null
          source_at: string | null
        }
        Insert: {
          id?: number
          at?: string
          ok?: boolean
          size_bytes?: number | null
          note?: string | null
          kind?: string
          counts?: Json | null
          files?: number | null
          artifact?: string | null
          source_at?: string | null
        }
        Update: {
          id?: number
          at?: string
          ok?: boolean
          size_bytes?: number | null
          note?: string | null
          kind?: string
          counts?: Json | null
          files?: number | null
          artifact?: string | null
          source_at?: string | null
        }
        Relationships: []
      }
      backup_songs: {
        Row: {
          id: number
          book_id: number | null
          code: string
          title: string
          key: string | null
          topic: number | null
          page: number | null
          pages: number
          images: string[] | null
          norm: string | null
          hidden: boolean
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: number
          book_id?: number | null
          code: string
          title: string
          key?: string | null
          topic?: number | null
          page?: number | null
          pages?: number
          images?: string[] | null
          norm?: string | null
          hidden?: boolean
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: number
          book_id?: number | null
          code?: string
          title?: string
          key?: string | null
          topic?: number | null
          page?: number | null
          pages?: number
          images?: string[] | null
          norm?: string | null
          hidden?: boolean
          created_by?: string | null
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "backup_songs_book_id_fkey"; columns: ["book_id"]; isOneToOne: false; referencedRelation: "backup_books"; referencedColumns: ["id"] },
          { foreignKeyName: "backup_songs_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      cue_sheets: {
        Row: {
          id: number
          service_id: string
          path: string | null
          pages: number | null
          images: string[] | null
          by_id: string | null
          by_name: string | null
          updated_at: string
        }
        Insert: {
          id?: number
          service_id: string
          path?: string | null
          pages?: number | null
          images?: string[] | null
          by_id?: string | null
          by_name?: string | null
          updated_at?: string
        }
        Update: {
          id?: number
          service_id?: string
          path?: string | null
          pages?: number | null
          images?: string[] | null
          by_id?: string | null
          by_name?: string | null
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "cue_sheets_by_id_fkey"; columns: ["by_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "cue_sheets_service_id_fkey"; columns: ["service_id"]; isOneToOne: true; referencedRelation: "services"; referencedColumns: ["id"] },
        ]
      }
      eval_items: {
        Row: {
          code: string
          area: string
          label: string
          sort_order: number
        }
        Insert: {
          code: string
          area: string
          label: string
          sort_order: number
        }
        Update: {
          code?: string
          area?: string
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      forecast_exits: {
        Row: {
          id: number
          member_id: string
          scenario: string
          reason: string
          out_term: number
          back_term: number | null
          note: string | null
          created_by: string | null
          updated_at: string
        }
        Insert: {
          id?: number
          member_id: string
          scenario: string
          reason: string
          out_term: number
          back_term?: number | null
          note?: string | null
          created_by?: string | null
          updated_at?: string
        }
        Update: {
          id?: number
          member_id?: string
          scenario?: string
          reason?: string
          out_term?: number
          back_term?: number | null
          note?: string | null
          created_by?: string | null
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "forecast_exits_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "forecast_exits_member_id_fkey"; columns: ["member_id"]; isOneToOne: true; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      forecast_heirs: {
        Row: {
          role_title: string
          member_id: string
          rank: number
          created_by: string | null
          created_at: string
        }
        Insert: {
          role_title: string
          member_id: string
          rank?: number
          created_by?: string | null
          created_at?: string
        }
        Update: {
          role_title?: string
          member_id?: string
          rank?: number
          created_by?: string | null
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "forecast_heirs_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "forecast_heirs_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "forecast_heirs_role_title_fkey"; columns: ["role_title"]; isOneToOne: false; referencedRelation: "role_titles"; referencedColumns: ["code"] },
        ]
      }
      guests: {
        Row: {
          id: string
          name: string
          positions: string[]
          phone: string | null
          note: string | null
          is_active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          positions?: string[]
          phone?: string | null
          note?: string | null
          is_active?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          positions?: string[]
          phone?: string | null
          note?: string | null
          is_active?: boolean
          created_at?: string
        }
        Relationships: []
      }
      ink_extra: {
        Row: {
          id: number
          target: string
          ver: string | null
          service_id: string | null
          page: number
          cid: string
          stroke: Json
          author: string | null
          author_name: string | null
          valid_from: string
          created_at: string
          deleted_from: string | null
          deleted_at: string | null
          deleted_by: string | null
        }
        Insert: {
          id?: number
          target: string
          ver?: string | null
          service_id?: string | null
          page: number
          cid: string
          stroke: Json
          author?: string | null
          author_name?: string | null
          valid_from: string
          created_at?: string
          deleted_from?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
        }
        Update: {
          id?: number
          target?: string
          ver?: string | null
          service_id?: string | null
          page?: number
          cid?: string
          stroke?: Json
          author?: string | null
          author_name?: string | null
          valid_from?: string
          created_at?: string
          deleted_from?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
        }
        Relationships: [
          { foreignKeyName: "ink_extra_author_fkey"; columns: ["author"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "ink_extra_deleted_by_fkey"; columns: ["deleted_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "ink_extra_service_id_fkey"; columns: ["service_id"]; isOneToOne: false; referencedRelation: "services"; referencedColumns: ["id"] },
        ]
      }
      interview_evaluations: {
        Row: {
          application_id: string
          interviewer_id: string
          scores: Json
          note: string | null
          updated_at: string
          stage_id: string
        }
        Insert: {
          application_id: string
          interviewer_id: string
          scores?: Json
          note?: string | null
          updated_at?: string
          stage_id: string
        }
        Update: {
          application_id?: string
          interviewer_id?: string
          scores?: Json
          note?: string | null
          updated_at?: string
          stage_id?: string
        }
        Relationships: [
          { foreignKeyName: "interview_evaluations_application_id_fkey"; columns: ["application_id"]; isOneToOne: false; referencedRelation: "applications"; referencedColumns: ["id"] },
          { foreignKeyName: "interview_evaluations_interviewer_id_fkey"; columns: ["interviewer_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "interview_evaluations_stage_id_fkey"; columns: ["stage_id"]; isOneToOne: false; referencedRelation: "posting_stages"; referencedColumns: ["id"] },
        ]
      }
      lineup_history: {
        Row: {
          id: number
          service_date: string
          position: string
          slot: number
          person_name: string
          is_guest: boolean
          member_id: string | null
        }
        Insert: {
          id?: number
          service_date: string
          position: string
          slot?: number
          person_name: string
          is_guest?: boolean
          member_id?: string | null
        }
        Update: {
          id?: number
          service_date?: string
          position?: string
          slot?: number
          person_name?: string
          is_guest?: boolean
          member_id?: string | null
        }
        Relationships: [
          { foreignKeyName: "lineup_history_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "lineup_history_position_fkey"; columns: ["position"]; isOneToOne: false; referencedRelation: "positions"; referencedColumns: ["code"] },
        ]
      }
      live_changes: {
        Row: {
          tbl: string
          actor: string | null
          at: string
        }
        Insert: {
          tbl: string
          actor?: string | null
          at?: string
        }
        Update: {
          tbl?: string
          actor?: string | null
          at?: string
        }
        Relationships: []
      }
      medley_songs: {
        Row: {
          medley_id: number
          ord: number
          song_id: number
          key: string | null
        }
        Insert: {
          medley_id: number
          ord: number
          song_id: number
          key?: string | null
        }
        Update: {
          medley_id?: number
          ord?: number
          song_id?: number
          key?: string | null
        }
        Relationships: [
          { foreignKeyName: "medley_songs_medley_id_fkey"; columns: ["medley_id"]; isOneToOne: false; referencedRelation: "medleys"; referencedColumns: ["id"] },
          { foreignKeyName: "medley_songs_song_id_fkey"; columns: ["song_id"]; isOneToOne: false; referencedRelation: "songs"; referencedColumns: ["id"] },
        ]
      }
      medleys: {
        Row: {
          id: number
          title: string
          norm: string
          ref_yt: string | null
          ref_start: number | null
          ref_end: number | null
          team_sec: number | null
          memo: string | null
          from_song: string | null
          created_by: string | null
          created_at: string
          updated_at: string
          refs: Json
        }
        Insert: {
          id?: number
          title: string
          norm: string
          ref_yt?: string | null
          ref_start?: number | null
          ref_end?: number | null
          team_sec?: number | null
          memo?: string | null
          from_song?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
          refs?: Json
        }
        Update: {
          id?: number
          title?: string
          norm?: string
          ref_yt?: string | null
          ref_start?: number | null
          ref_end?: number | null
          team_sec?: number | null
          memo?: string | null
          from_song?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
          refs?: Json
        }
        Relationships: [
          { foreignKeyName: "medleys_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      member_extra_positions: {
        Row: {
          member_id: string
          position_code: string
        }
        Insert: {
          member_id: string
          position_code: string
        }
        Update: {
          member_id?: string
          position_code?: string
        }
        Relationships: [
          { foreignKeyName: "member_extra_positions_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "member_extra_positions_position_code_fkey"; columns: ["position_code"]; isOneToOne: false; referencedRelation: "positions"; referencedColumns: ["code"] },
        ]
      }
      member_notes: {
        Row: {
          member_id: string
          note: string
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          member_id: string
          note: string
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          member_id?: string
          note?: string
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "member_notes_member_id_fkey"; columns: ["member_id"]; isOneToOne: true; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "member_notes_updated_by_fkey"; columns: ["updated_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      member_skills: {
        Row: {
          member_id: string
          position_code: string
          level: number
          updated_at: string
        }
        Insert: {
          member_id: string
          position_code: string
          level: number
          updated_at?: string
        }
        Update: {
          member_id?: string
          position_code?: string
          level?: number
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "member_skills_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "member_skills_position_code_fkey"; columns: ["position_code"]; isOneToOne: false; referencedRelation: "positions"; referencedColumns: ["code"] },
        ]
      }
      members: {
        Row: {
          id: string
          application_id: string | null
          name: string
          phone: string | null
          email: string | null
          role: string
          main_position: string | null
          is_active: boolean
          joined_at: string
          created_at: string
          must_change_password: boolean
          status: string
          small_group: string | null
          served_since: string | null
          gender: string | null
          is_owner: boolean
          cohort: number | null
          birth_date: string | null
          gift_join: boolean | null
          role_title: string | null
          title_until: number | null
        }
        Insert: {
          id: string
          application_id?: string | null
          name: string
          phone?: string | null
          email?: string | null
          role?: string
          main_position?: string | null
          is_active?: boolean
          joined_at?: string
          created_at?: string
          must_change_password?: boolean
          status?: string
          small_group?: string | null
          served_since?: string | null
          gender?: string | null
          is_owner?: boolean
          cohort?: number | null
          birth_date?: string | null
          gift_join?: boolean | null
          role_title?: string | null
          title_until?: number | null
        }
        Update: {
          id?: string
          application_id?: string | null
          name?: string
          phone?: string | null
          email?: string | null
          role?: string
          main_position?: string | null
          is_active?: boolean
          joined_at?: string
          created_at?: string
          must_change_password?: boolean
          status?: string
          small_group?: string | null
          served_since?: string | null
          gender?: string | null
          is_owner?: boolean
          cohort?: number | null
          birth_date?: string | null
          gift_join?: boolean | null
          role_title?: string | null
          title_until?: number | null
        }
        Relationships: [
          { foreignKeyName: "members_application_id_fkey"; columns: ["application_id"]; isOneToOne: true; referencedRelation: "applications"; referencedColumns: ["id"] },
          { foreignKeyName: "members_main_position_fkey"; columns: ["main_position"]; isOneToOne: false; referencedRelation: "positions"; referencedColumns: ["code"] },
          { foreignKeyName: "members_role_title_fkey"; columns: ["role_title"]; isOneToOne: false; referencedRelation: "role_titles"; referencedColumns: ["code"] },
        ]
      }
      message_log: {
        Row: {
          id: number
          application_id: string
          template_code: string
          sent_by: string | null
          sent_at: string
          note: string | null
        }
        Insert: {
          id?: number
          application_id: string
          template_code: string
          sent_by?: string | null
          sent_at?: string
          note?: string | null
        }
        Update: {
          id?: number
          application_id?: string
          template_code?: string
          sent_by?: string | null
          sent_at?: string
          note?: string | null
        }
        Relationships: [
          { foreignKeyName: "message_log_application_id_fkey"; columns: ["application_id"]; isOneToOne: false; referencedRelation: "applications"; referencedColumns: ["id"] },
          { foreignKeyName: "message_log_sent_by_fkey"; columns: ["sent_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "message_log_template_code_fkey"; columns: ["template_code"]; isOneToOne: false; referencedRelation: "message_templates"; referencedColumns: ["code"] },
        ]
      }
      message_templates: {
        Row: {
          code: string
          title: string
          timing: string
          sensitive: boolean
          body: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          code: string
          title: string
          timing: string
          sensitive?: boolean
          body: string
          sort_order: number
          updated_at?: string
        }
        Update: {
          code?: string
          title?: string
          timing?: string
          sensitive?: boolean
          body?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      metro_live: {
        Row: {
          service_id: string
          on_: boolean
          bpm: number | null
          meter: string | null
          t0: number | null
          ord: number | null
          title: string | null
          by_id: string | null
          by_name: string | null
          seq: number
          updated_at: string
        }
        Insert: {
          service_id: string
          on_?: boolean
          bpm?: number | null
          meter?: string | null
          t0?: number | null
          ord?: number | null
          title?: string | null
          by_id?: string | null
          by_name?: string | null
          seq?: number
          updated_at?: string
        }
        Update: {
          service_id?: string
          on_?: boolean
          bpm?: number | null
          meter?: string | null
          t0?: number | null
          ord?: number | null
          title?: string | null
          by_id?: string | null
          by_name?: string | null
          seq?: number
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "metro_live_by_id_fkey"; columns: ["by_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "metro_live_service_id_fkey"; columns: ["service_id"]; isOneToOne: true; referencedRelation: "services"; referencedColumns: ["id"] },
        ]
      }
      ministries: {
        Row: {
          id: string
          name: string
          required_positions: string[]
          response_mode: string
          response_open: boolean
          response_deadline: string | null
          target_mode: string
          practice_mode: string
          poll_from: string | null
          poll_to: string | null
          poll_day_start: string
          poll_day_end: string
          practice_minutes: number
          poll_deadline: string | null
          poll_open: boolean
          note: string | null
          created_by: string | null
          created_at: string
          updated_at: string
          poll_dates: string[] | null
        }
        Insert: {
          id?: string
          name: string
          required_positions?: string[]
          response_mode?: string
          response_open?: boolean
          response_deadline?: string | null
          target_mode?: string
          practice_mode?: string
          poll_from?: string | null
          poll_to?: string | null
          poll_day_start?: string
          poll_day_end?: string
          practice_minutes?: number
          poll_deadline?: string | null
          poll_open?: boolean
          note?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
          poll_dates?: string[] | null
        }
        Update: {
          id?: string
          name?: string
          required_positions?: string[]
          response_mode?: string
          response_open?: boolean
          response_deadline?: string | null
          target_mode?: string
          practice_mode?: string
          poll_from?: string | null
          poll_to?: string | null
          poll_day_start?: string
          poll_day_end?: string
          practice_minutes?: number
          poll_deadline?: string | null
          poll_open?: boolean
          note?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
          poll_dates?: string[] | null
        }
        Relationships: [
          { foreignKeyName: "ministries_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      ministry_availability: {
        Row: {
          service_id: string
          member_id: string
          available: boolean
          updated_at: string
          maybe: boolean
          reason_tag: string | null
          reason: string | null
        }
        Insert: {
          service_id: string
          member_id: string
          available: boolean
          updated_at?: string
          maybe?: boolean
          reason_tag?: string | null
          reason?: string | null
        }
        Update: {
          service_id?: string
          member_id?: string
          available?: boolean
          updated_at?: string
          maybe?: boolean
          reason_tag?: string | null
          reason?: string | null
        }
        Relationships: [
          { foreignKeyName: "ministry_availability_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "ministry_availability_service_id_fkey"; columns: ["service_id"]; isOneToOne: false; referencedRelation: "services"; referencedColumns: ["id"] },
        ]
      }
      ministry_poll: {
        Row: {
          ministry_id: string
          member_id: string
          slots: string[]
          updated_at: string
        }
        Insert: {
          ministry_id: string
          member_id: string
          slots?: string[]
          updated_at?: string
        }
        Update: {
          ministry_id?: string
          member_id?: string
          slots?: string[]
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "ministry_poll_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "ministry_poll_ministry_id_fkey"; columns: ["ministry_id"]; isOneToOne: false; referencedRelation: "ministries"; referencedColumns: ["id"] },
        ]
      }
      ministry_practices: {
        Row: {
          id: string
          ministry_id: string
          practice_date: string
          start_time: string
          end_time: string
          created_at: string
          service_id: string | null
        }
        Insert: {
          id?: string
          ministry_id: string
          practice_date: string
          start_time: string
          end_time: string
          created_at?: string
          service_id?: string | null
        }
        Update: {
          id?: string
          ministry_id?: string
          practice_date?: string
          start_time?: string
          end_time?: string
          created_at?: string
          service_id?: string | null
        }
        Relationships: [
          { foreignKeyName: "ministry_practices_ministry_id_fkey"; columns: ["ministry_id"]; isOneToOne: false; referencedRelation: "ministries"; referencedColumns: ["id"] },
          { foreignKeyName: "ministry_practices_service_id_fkey"; columns: ["service_id"]; isOneToOne: false; referencedRelation: "services"; referencedColumns: ["id"] },
        ]
      }
      ministry_targets: {
        Row: {
          ministry_id: string
          member_id: string
        }
        Insert: {
          ministry_id: string
          member_id: string
        }
        Update: {
          ministry_id?: string
          member_id?: string
        }
        Relationships: [
          { foreignKeyName: "ministry_targets_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "ministry_targets_ministry_id_fkey"; columns: ["ministry_id"]; isOneToOne: false; referencedRelation: "ministries"; referencedColumns: ["id"] },
        ]
      }
      my_pages: {
        Row: {
          id: number
          member_id: string
          name: string
          path: string | null
          pages: number | null
          images: string[] | null
          scope: string
          service_id: string | null
          song_id: number | null
          anchor: string
          share_part: string | null
          created_at: string
        }
        Insert: {
          id?: number
          member_id?: string
          name: string
          path?: string | null
          pages?: number | null
          images?: string[] | null
          scope: string
          service_id?: string | null
          song_id?: number | null
          anchor?: string
          share_part?: string | null
          created_at?: string
        }
        Update: {
          id?: number
          member_id?: string
          name?: string
          path?: string | null
          pages?: number | null
          images?: string[] | null
          scope?: string
          service_id?: string | null
          song_id?: number | null
          anchor?: string
          share_part?: string | null
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "my_pages_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "my_pages_service_id_fkey"; columns: ["service_id"]; isOneToOne: false; referencedRelation: "services"; referencedColumns: ["id"] },
          { foreignKeyName: "my_pages_share_part_fkey"; columns: ["share_part"]; isOneToOne: false; referencedRelation: "positions"; referencedColumns: ["code"] },
          { foreignKeyName: "my_pages_song_id_fkey"; columns: ["song_id"]; isOneToOne: false; referencedRelation: "songs"; referencedColumns: ["id"] },
        ]
      }
      news_seen: {
        Row: {
          member_id: string
          ver: string
          seen_at: string
        }
        Insert: {
          member_id: string
          ver: string
          seen_at?: string
        }
        Update: {
          member_id?: string
          ver?: string
          seen_at?: string
        }
        Relationships: [
          { foreignKeyName: "news_seen_member_id_fkey"; columns: ["member_id"]; isOneToOne: true; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      notification_inbox: {
        Row: {
          notification_id: number
          member_id: string
          title: string
          body: string | null
          read_at: string | null
        }
        Insert: {
          notification_id: number
          member_id: string
          title: string
          body?: string | null
          read_at?: string | null
        }
        Update: {
          notification_id?: number
          member_id?: string
          title?: string
          body?: string | null
          read_at?: string | null
        }
        Relationships: [
          { foreignKeyName: "notification_inbox_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "notification_inbox_notification_id_fkey"; columns: ["notification_id"]; isOneToOne: false; referencedRelation: "notifications"; referencedColumns: ["id"] },
        ]
      }
      notifications: {
        Row: {
          id: number
          kind: string
          title: string
          body: string | null
          url: string | null
          target_label: string | null
          recipients: number
          pushed: number
          created_by: string | null
          created_at: string
          ctx_key: string | null
        }
        Insert: {
          id?: number
          kind: string
          title: string
          body?: string | null
          url?: string | null
          target_label?: string | null
          recipients?: number
          pushed?: number
          created_by?: string | null
          created_at?: string
          ctx_key?: string | null
        }
        Update: {
          id?: number
          kind?: string
          title?: string
          body?: string | null
          url?: string | null
          target_label?: string | null
          recipients?: number
          pushed?: number
          created_by?: string | null
          created_at?: string
          ctx_key?: string | null
        }
        Relationships: [
          { foreignKeyName: "notifications_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      notify_sent: {
        Row: {
          key: string
          sent_at: string
          done: boolean
          claimed_at: string | null
        }
        Insert: {
          key: string
          sent_at?: string
          done?: boolean
          claimed_at?: string | null
        }
        Update: {
          key?: string
          sent_at?: string
          done?: boolean
          claimed_at?: string | null
        }
        Relationships: []
      }
      notify_settings: {
        Row: {
          kind: string
          enabled: boolean
          title: string
          body: string
          schedule: Json | null
          updated_at: string
        }
        Insert: {
          kind: string
          enabled?: boolean
          title: string
          body?: string
          schedule?: Json | null
          updated_at?: string
        }
        Update: {
          kind?: string
          enabled?: boolean
          title?: string
          body?: string
          schedule?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      nurture_grades: {
        Row: {
          member_id: string
          grade: string
          prev_grade: string | null
          changed_at: string | null
          synced_at: string
        }
        Insert: {
          member_id: string
          grade: string
          prev_grade?: string | null
          changed_at?: string | null
          synced_at?: string
        }
        Update: {
          member_id?: string
          grade?: string
          prev_grade?: string | null
          changed_at?: string | null
          synced_at?: string
        }
        Relationships: [
          { foreignKeyName: "nurture_grades_member_id_fkey"; columns: ["member_id"]; isOneToOne: true; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      nurture_sync: {
        Row: {
          id: number
          synced_at: string | null
          ok: boolean | null
          matched: number | null
          missing: Json | null
          error: string | null
          by_name: string | null
        }
        Insert: {
          id?: number
          synced_at?: string | null
          ok?: boolean | null
          matched?: number | null
          missing?: Json | null
          error?: string | null
          by_name?: string | null
        }
        Update: {
          id?: number
          synced_at?: string | null
          ok?: boolean | null
          matched?: number | null
          missing?: Json | null
          error?: string | null
          by_name?: string | null
        }
        Relationships: []
      }
      occasions: {
        Row: {
          code: string
          name: string
          rule: Json
          sort_order: number
          active: boolean
          created_at: string
          rt_sec: number | null
        }
        Insert: {
          code: string
          name: string
          rule: Json
          sort_order?: number
          active?: boolean
          created_at?: string
          rt_sec?: number | null
        }
        Update: {
          code?: string
          name?: string
          rule?: Json
          sort_order?: number
          active?: boolean
          created_at?: string
          rt_sec?: number | null
        }
        Relationships: []
      }
      ops_secrets: {
        Row: {
          name: string
          value: string
          note: string | null
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          name: string
          value: string
          note?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          name?: string
          value?: string
          note?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "ops_secrets_updated_by_fkey"; columns: ["updated_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      part_picks: {
        Row: {
          member_id: string
          service_id: string
          song_id: number | null
          part_sheet_id: number
          updated_at: string
          proc_id: number | null
          extra_id: number | null
          tgt: string
        }
        Insert: {
          member_id?: string
          service_id: string
          song_id?: number | null
          part_sheet_id: number
          updated_at?: string
          proc_id?: number | null
          extra_id?: number | null
          tgt?: string
        }
        Update: {
          member_id?: string
          service_id?: string
          song_id?: number | null
          part_sheet_id?: number
          updated_at?: string
          proc_id?: number | null
          extra_id?: number | null
          tgt?: string
        }
        Relationships: [
          { foreignKeyName: "part_picks_extra_id_fkey"; columns: ["extra_id"]; isOneToOne: false; referencedRelation: "service_extras"; referencedColumns: ["id"] },
          { foreignKeyName: "part_picks_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "part_picks_part_sheet_id_fkey"; columns: ["part_sheet_id"]; isOneToOne: false; referencedRelation: "part_sheets"; referencedColumns: ["id"] },
          { foreignKeyName: "part_picks_proc_id_fkey"; columns: ["proc_id"]; isOneToOne: false; referencedRelation: "worship_proc"; referencedColumns: ["id"] },
          { foreignKeyName: "part_picks_service_id_fkey"; columns: ["service_id"]; isOneToOne: false; referencedRelation: "services"; referencedColumns: ["id"] },
          { foreignKeyName: "part_picks_song_id_fkey"; columns: ["song_id"]; isOneToOne: false; referencedRelation: "songs"; referencedColumns: ["id"] },
        ]
      }
      part_sheets: {
        Row: {
          id: number
          song_id: number | null
          part: string
          name: string
          key: string | null
          pages: number
          path: string
          size_bytes: number | null
          thumb: string | null
          created_by: string | null
          by_name: string | null
          created_at: string
          proc_id: number | null
          extra_id: number | null
        }
        Insert: {
          id?: number
          song_id?: number | null
          part: string
          name: string
          key?: string | null
          pages: number
          path: string
          size_bytes?: number | null
          thumb?: string | null
          created_by?: string | null
          by_name?: string | null
          created_at?: string
          proc_id?: number | null
          extra_id?: number | null
        }
        Update: {
          id?: number
          song_id?: number | null
          part?: string
          name?: string
          key?: string | null
          pages?: number
          path?: string
          size_bytes?: number | null
          thumb?: string | null
          created_by?: string | null
          by_name?: string | null
          created_at?: string
          proc_id?: number | null
          extra_id?: number | null
        }
        Relationships: [
          { foreignKeyName: "part_sheets_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "part_sheets_extra_id_fkey"; columns: ["extra_id"]; isOneToOne: false; referencedRelation: "service_extras"; referencedColumns: ["id"] },
          { foreignKeyName: "part_sheets_part_fkey"; columns: ["part"]; isOneToOne: false; referencedRelation: "positions"; referencedColumns: ["code"] },
          { foreignKeyName: "part_sheets_proc_id_fkey"; columns: ["proc_id"]; isOneToOne: false; referencedRelation: "worship_proc"; referencedColumns: ["id"] },
          { foreignKeyName: "part_sheets_song_id_fkey"; columns: ["song_id"]; isOneToOne: false; referencedRelation: "songs"; referencedColumns: ["id"] },
        ]
      }
      pledge_talks: {
        Row: {
          id: string
          member_id: string
          talk_date: string
          kind: string
          body: string
          author_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          member_id: string
          talk_date?: string
          kind: string
          body: string
          author_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          member_id?: string
          talk_date?: string
          kind?: string
          body?: string
          author_id?: string | null
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "pledge_talks_author_id_fkey"; columns: ["author_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "pledge_talks_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      pledge_versions: {
        Row: {
          id: number
          title: string
          content: string
          is_active: boolean
          created_at: string
        }
        Insert: {
          id?: number
          title: string
          content: string
          is_active?: boolean
          created_at?: string
        }
        Update: {
          id?: number
          title?: string
          content?: string
          is_active?: boolean
          created_at?: string
        }
        Relationships: []
      }
      pledges: {
        Row: {
          id: string
          member_id: string
          body: string
          created_at: string
          updated_at: string
          ended_at: string | null
        }
        Insert: {
          id?: string
          member_id: string
          body: string
          created_at?: string
          updated_at?: string
          ended_at?: string | null
        }
        Update: {
          id?: string
          member_id?: string
          body?: string
          created_at?: string
          updated_at?: string
          ended_at?: string | null
        }
        Relationships: [
          { foreignKeyName: "pledges_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      poll_options: {
        Row: {
          id: number
          poll_id: number
          label: string
          sort_order: number
        }
        Insert: {
          id?: number
          poll_id: number
          label: string
          sort_order?: number
        }
        Update: {
          id?: number
          poll_id?: number
          label?: string
          sort_order?: number
        }
        Relationships: [
          { foreignKeyName: "poll_options_poll_id_fkey"; columns: ["poll_id"]; isOneToOne: false; referencedRelation: "polls"; referencedColumns: ["id"] },
        ]
      }
      poll_votes: {
        Row: {
          poll_id: number
          option_id: number
          member_id: string
          voted_at: string
        }
        Insert: {
          poll_id: number
          option_id: number
          member_id: string
          voted_at?: string
        }
        Update: {
          poll_id?: number
          option_id?: number
          member_id?: string
          voted_at?: string
        }
        Relationships: [
          { foreignKeyName: "poll_votes_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "poll_votes_option_id_fkey"; columns: ["option_id"]; isOneToOne: false; referencedRelation: "poll_options"; referencedColumns: ["id"] },
          { foreignKeyName: "poll_votes_poll_id_fkey"; columns: ["poll_id"]; isOneToOne: false; referencedRelation: "polls"; referencedColumns: ["id"] },
        ]
      }
      polls: {
        Row: {
          id: number
          notification_id: number | null
          question: string
          multi: boolean
          anonymous: boolean
          deadline: string
          closed_at: string | null
          created_by: string | null
          created_at: string
          results_hidden: boolean
        }
        Insert: {
          id?: number
          notification_id?: number | null
          question: string
          multi?: boolean
          anonymous?: boolean
          deadline: string
          closed_at?: string | null
          created_by?: string | null
          created_at?: string
          results_hidden?: boolean
        }
        Update: {
          id?: number
          notification_id?: number | null
          question?: string
          multi?: boolean
          anonymous?: boolean
          deadline?: string
          closed_at?: string | null
          created_by?: string | null
          created_at?: string
          results_hidden?: boolean
        }
        Relationships: [
          { foreignKeyName: "polls_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "polls_notification_id_fkey"; columns: ["notification_id"]; isOneToOne: true; referencedRelation: "notifications"; referencedColumns: ["id"] },
        ]
      }
      positions: {
        Row: {
          code: string
          name: string
          kind: string
          max_count: number
          sort_order: number
          is_recruiting: boolean
          base_count: number
          short_name: string | null
          active: boolean
          can_cue: boolean
          can_metro: boolean
        }
        Insert: {
          code: string
          name: string
          kind: string
          max_count: number
          sort_order: number
          is_recruiting?: boolean
          base_count?: number
          short_name?: string | null
          active?: boolean
          can_cue?: boolean
          can_metro?: boolean
        }
        Update: {
          code?: string
          name?: string
          kind?: string
          max_count?: number
          sort_order?: number
          is_recruiting?: boolean
          base_count?: number
          short_name?: string | null
          active?: boolean
          can_cue?: boolean
          can_metro?: boolean
        }
        Relationships: []
      }
      posting_questions: {
        Row: {
          id: string
          posting_id: string
          sort_order: number
          kind: string
          label: string
          help: string | null
          options: Json
          required: boolean
          positions: string[] | null
          field: string | null
          hidden_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          posting_id: string
          sort_order: number
          kind: string
          label: string
          help?: string | null
          options?: Json
          required?: boolean
          positions?: string[] | null
          field?: string | null
          hidden_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          posting_id?: string
          sort_order?: number
          kind?: string
          label?: string
          help?: string | null
          options?: Json
          required?: boolean
          positions?: string[] | null
          field?: string | null
          hidden_at?: string | null
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "posting_questions_posting_id_fkey"; columns: ["posting_id"]; isOneToOne: false; referencedRelation: "postings"; referencedColumns: ["id"] },
        ]
      }
      posting_stages: {
        Row: {
          id: string
          posting_id: string
          sort_order: number
          kind: string
          name: string
          config: Json
          hidden_at: string | null
        }
        Insert: {
          id?: string
          posting_id: string
          sort_order: number
          kind: string
          name: string
          config?: Json
          hidden_at?: string | null
        }
        Update: {
          id?: string
          posting_id?: string
          sort_order?: number
          kind?: string
          name?: string
          config?: Json
          hidden_at?: string | null
        }
        Relationships: [
          { foreignKeyName: "posting_stages_posting_id_fkey"; columns: ["posting_id"]; isOneToOne: false; referencedRelation: "postings"; referencedColumns: ["id"] },
        ]
      }
      postings: {
        Row: {
          id: string
          title: string
          cohort: number | null
          status: string
          opens_on: string | null
          closes_on: string | null
          positions: string[]
          intro: string | null
          agree_note: string | null
          privacy_items: string | null
          slug: string | null
          copied_from: string | null
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          title: string
          cohort?: number | null
          status?: string
          opens_on?: string | null
          closes_on?: string | null
          positions?: string[]
          intro?: string | null
          agree_note?: string | null
          privacy_items?: string | null
          slug?: string | null
          copied_from?: string | null
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          title?: string
          cohort?: number | null
          status?: string
          opens_on?: string | null
          closes_on?: string | null
          positions?: string[]
          intro?: string | null
          agree_note?: string | null
          privacy_items?: string | null
          slug?: string | null
          copied_from?: string | null
          sort_order?: number
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "postings_copied_from_fkey"; columns: ["copied_from"]; isOneToOne: false; referencedRelation: "postings"; referencedColumns: ["id"] },
        ]
      }
      practice_answers: {
        Row: {
          practice_id: string
          member_id: string
          available: boolean
          updated_at: string
          maybe: boolean
          reason_tag: string | null
          reason: string | null
        }
        Insert: {
          practice_id: string
          member_id: string
          available: boolean
          updated_at?: string
          maybe?: boolean
          reason_tag?: string | null
          reason?: string | null
        }
        Update: {
          practice_id?: string
          member_id?: string
          available?: boolean
          updated_at?: string
          maybe?: boolean
          reason_tag?: string | null
          reason?: string | null
        }
        Relationships: [
          { foreignKeyName: "practice_answers_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "practice_answers_practice_id_fkey"; columns: ["practice_id"]; isOneToOne: false; referencedRelation: "ministry_practices"; referencedColumns: ["id"] },
        ]
      }
      practice_attendance: {
        Row: {
          practice_id: string
          member_id: string
          status: string
          reason_tag: string | null
          reason: string | null
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          practice_id: string
          member_id: string
          status: string
          reason_tag?: string | null
          reason?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          practice_id?: string
          member_id?: string
          status?: string
          reason_tag?: string | null
          reason?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "practice_attendance_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "practice_attendance_practice_id_fkey"; columns: ["practice_id"]; isOneToOne: false; referencedRelation: "ministry_practices"; referencedColumns: ["id"] },
          { foreignKeyName: "practice_attendance_updated_by_fkey"; columns: ["updated_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      practice_votes: {
        Row: {
          meeting_date: string
          poll_id: number | null
          prev_start: string | null
          prev_end: string | null
          new_start: string | null
          new_end: string | null
          state: string
          decided_at: string | null
          decided_by: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          meeting_date: string
          poll_id?: number | null
          prev_start?: string | null
          prev_end?: string | null
          new_start?: string | null
          new_end?: string | null
          state?: string
          decided_at?: string | null
          decided_by?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          meeting_date?: string
          poll_id?: number | null
          prev_start?: string | null
          prev_end?: string | null
          new_start?: string | null
          new_end?: string | null
          state?: string
          decided_at?: string | null
          decided_by?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "practice_votes_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "practice_votes_decided_by_fkey"; columns: ["decided_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "practice_votes_poll_id_fkey"; columns: ["poll_id"]; isOneToOne: false; referencedRelation: "polls"; referencedColumns: ["id"] },
        ]
      }
      prayer_taps: {
        Row: {
          id: number
          week_of: string
          member_id: string
          tapped_at: string
        }
        Insert: {
          id?: number
          week_of: string
          member_id: string
          tapped_at?: string
        }
        Update: {
          id?: number
          week_of?: string
          member_id?: string
          tapped_at?: string
        }
        Relationships: [
          { foreignKeyName: "prayer_taps_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      prayers: {
        Row: {
          id: number
          member_id: string
          author_id: string | null
          body: string
          urgent: boolean
          week_of: string
          created_at: string
          updated_at: string
          hidden_at: string | null
          hidden_by: string | null
          anon: boolean
          share: boolean
        }
        Insert: {
          id?: number
          member_id: string
          author_id?: string | null
          body: string
          urgent?: boolean
          week_of: string
          created_at?: string
          updated_at?: string
          hidden_at?: string | null
          hidden_by?: string | null
          anon?: boolean
          share?: boolean
        }
        Update: {
          id?: number
          member_id?: string
          author_id?: string | null
          body?: string
          urgent?: boolean
          week_of?: string
          created_at?: string
          updated_at?: string
          hidden_at?: string | null
          hidden_by?: string | null
          anon?: boolean
          share?: boolean
        }
        Relationships: [
          { foreignKeyName: "prayers_author_id_fkey"; columns: ["author_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "prayers_hidden_by_fkey"; columns: ["hidden_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "prayers_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      proc_kinds: {
        Row: {
          code: string
          name: string
          tag: string | null
          rule: string
          sort_order: number
          active: boolean
          created_at: string
          occasion: string | null
        }
        Insert: {
          code: string
          name: string
          tag?: string | null
          rule?: string
          sort_order?: number
          active?: boolean
          created_at?: string
          occasion?: string | null
        }
        Update: {
          code?: string
          name?: string
          tag?: string | null
          rule?: string
          sort_order?: number
          active?: boolean
          created_at?: string
          occasion?: string | null
        }
        Relationships: [
          { foreignKeyName: "proc_kinds_occasion_fkey"; columns: ["occasion"]; isOneToOne: false; referencedRelation: "occasions"; referencedColumns: ["code"] },
        ]
      }
      push_subscriptions: {
        Row: {
          endpoint: string
          member_id: string
          p256dh: string
          auth: string
          user_agent: string | null
          created_at: string
          last_used_at: string | null
        }
        Insert: {
          endpoint: string
          member_id: string
          p256dh: string
          auth: string
          user_agent?: string | null
          created_at?: string
          last_used_at?: string | null
        }
        Update: {
          endpoint?: string
          member_id?: string
          p256dh?: string
          auth?: string
          user_agent?: string | null
          created_at?: string
          last_used_at?: string | null
        }
        Relationships: [
          { foreignKeyName: "push_subscriptions_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      role_titles: {
        Row: {
          code: string
          name: string
          short: string | null
          sort_order: number
          created_at: string
        }
        Insert: {
          code: string
          name: string
          short?: string | null
          sort_order?: number
          created_at?: string
        }
        Update: {
          code?: string
          name?: string
          short?: string | null
          sort_order?: number
          created_at?: string
        }
        Relationships: []
      }
      service_extras: {
        Row: {
          id: number
          service_id: string
          title: string
          memo: string | null
          key: string | null
          path: string | null
          pages: number | null
          images: string[] | null
          bpm: number | null
          meter: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: number
          service_id: string
          title: string
          memo?: string | null
          key?: string | null
          path?: string | null
          pages?: number | null
          images?: string[] | null
          bpm?: number | null
          meter?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: number
          service_id?: string
          title?: string
          memo?: string | null
          key?: string | null
          path?: string | null
          pages?: number | null
          images?: string[] | null
          bpm?: number | null
          meter?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "service_extras_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "service_extras_service_id_fkey"; columns: ["service_id"]; isOneToOne: false; referencedRelation: "services"; referencedColumns: ["id"] },
        ]
      }
      services: {
        Row: {
          id: string
          service_date: string
          status: string
          note: string | null
          published_at: string | null
          updated_at: string
          ministry_id: string | null
          label: string | null
          start_time: string | null
          end_time: string | null
          sort_order: number
          communion: boolean | null
          flow: string[] | null
          flow_at: string | null
          flow_by: string | null
          entrance_on: boolean | null
          occasions: Json | null
        }
        Insert: {
          id?: string
          service_date: string
          status?: string
          note?: string | null
          published_at?: string | null
          updated_at?: string
          ministry_id?: string | null
          label?: string | null
          start_time?: string | null
          end_time?: string | null
          sort_order?: number
          communion?: boolean | null
          flow?: string[] | null
          flow_at?: string | null
          flow_by?: string | null
          entrance_on?: boolean | null
          occasions?: Json | null
        }
        Update: {
          id?: string
          service_date?: string
          status?: string
          note?: string | null
          published_at?: string | null
          updated_at?: string
          ministry_id?: string | null
          label?: string | null
          start_time?: string | null
          end_time?: string | null
          sort_order?: number
          communion?: boolean | null
          flow?: string[] | null
          flow_at?: string | null
          flow_by?: string | null
          entrance_on?: boolean | null
          occasions?: Json | null
        }
        Relationships: [
          { foreignKeyName: "services_ministry_id_fkey"; columns: ["ministry_id"]; isOneToOne: false; referencedRelation: "ministries"; referencedColumns: ["id"] },
        ]
      }
      setlist_items: {
        Row: {
          id: number
          setlist_id: number
          ord: number
          song_id: number
          key: string | null
          medley: boolean
          refs: Json
          sheet_id: number | null
          page_from: number | null
          page_to: number | null
          duration_sec: number | null
          duration_src: string | null
          memo: string | null
          bpm: number | null
          meter: string | null
          diff_key: boolean
          join_prev: boolean
          medley_id: number | null
        }
        Insert: {
          id?: number
          setlist_id: number
          ord: number
          song_id: number
          key?: string | null
          medley?: boolean
          refs?: Json
          sheet_id?: number | null
          page_from?: number | null
          page_to?: number | null
          duration_sec?: number | null
          duration_src?: string | null
          memo?: string | null
          bpm?: number | null
          meter?: string | null
          diff_key?: boolean
          join_prev?: boolean
          medley_id?: number | null
        }
        Update: {
          id?: number
          setlist_id?: number
          ord?: number
          song_id?: number
          key?: string | null
          medley?: boolean
          refs?: Json
          sheet_id?: number | null
          page_from?: number | null
          page_to?: number | null
          duration_sec?: number | null
          duration_src?: string | null
          memo?: string | null
          bpm?: number | null
          meter?: string | null
          diff_key?: boolean
          join_prev?: boolean
          medley_id?: number | null
        }
        Relationships: [
          { foreignKeyName: "setlist_items_medley_id_fkey"; columns: ["medley_id"]; isOneToOne: false; referencedRelation: "medleys"; referencedColumns: ["id"] },
          { foreignKeyName: "setlist_items_setlist_id_fkey"; columns: ["setlist_id"]; isOneToOne: false; referencedRelation: "setlists"; referencedColumns: ["id"] },
          { foreignKeyName: "setlist_items_sheet_id_fkey"; columns: ["sheet_id"]; isOneToOne: false; referencedRelation: "sheet_versions"; referencedColumns: ["id"] },
          { foreignKeyName: "setlist_items_song_id_fkey"; columns: ["song_id"]; isOneToOne: false; referencedRelation: "songs"; referencedColumns: ["id"] },
        ]
      }
      setlist_versions: {
        Row: {
          setlist_id: number
          version: number
          snapshot: Json
          saved_at: string
          saved_by: string | null
        }
        Insert: {
          setlist_id: number
          version: number
          snapshot: Json
          saved_at?: string
          saved_by?: string | null
        }
        Update: {
          setlist_id?: number
          version?: number
          snapshot?: Json
          saved_at?: string
          saved_by?: string | null
        }
        Relationships: [
          { foreignKeyName: "setlist_versions_saved_by_fkey"; columns: ["saved_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "setlist_versions_setlist_id_fkey"; columns: ["setlist_id"]; isOneToOne: false; referencedRelation: "setlists"; referencedColumns: ["id"] },
        ]
      }
      setlists: {
        Row: {
          id: number
          service_date: string
          leaders: string[]
          note: string | null
          source: string
          created_at: string
          service_id: string | null
          status: string
          version: number
          notified_version: number
          published_at: string | null
          updated_at: string | null
          updated_by: string | null
          target_sec: number | null
          deadline: string | null
          pages: number | null
          changes: Json | null
          sheet_changes: Json | null
          sheet_told: number[] | null
          playlist_id: string | null
          playlist_sig: string | null
        }
        Insert: {
          id?: number
          service_date: string
          leaders?: string[]
          note?: string | null
          source?: string
          created_at?: string
          service_id?: string | null
          status?: string
          version?: number
          notified_version?: number
          published_at?: string | null
          updated_at?: string | null
          updated_by?: string | null
          target_sec?: number | null
          deadline?: string | null
          pages?: number | null
          changes?: Json | null
          sheet_changes?: Json | null
          sheet_told?: number[] | null
          playlist_id?: string | null
          playlist_sig?: string | null
        }
        Update: {
          id?: number
          service_date?: string
          leaders?: string[]
          note?: string | null
          source?: string
          created_at?: string
          service_id?: string | null
          status?: string
          version?: number
          notified_version?: number
          published_at?: string | null
          updated_at?: string | null
          updated_by?: string | null
          target_sec?: number | null
          deadline?: string | null
          pages?: number | null
          changes?: Json | null
          sheet_changes?: Json | null
          sheet_told?: number[] | null
          playlist_id?: string | null
          playlist_sig?: string | null
        }
        Relationships: [
          { foreignKeyName: "setlists_service_id_fkey"; columns: ["service_id"]; isOneToOne: true; referencedRelation: "services"; referencedColumns: ["id"] },
          { foreignKeyName: "setlists_updated_by_fkey"; columns: ["updated_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      share_links: {
        Row: {
          id: number
          token: string
          label: string
          active: boolean
          created_by: string | null
          created_at: string
          last_seen_at: string | null
          live_topic: string
        }
        Insert: {
          id?: number
          token: string
          label: string
          active?: boolean
          created_by?: string | null
          created_at?: string
          last_seen_at?: string | null
          live_topic?: string
        }
        Update: {
          id?: number
          token?: string
          label?: string
          active?: boolean
          created_by?: string | null
          created_at?: string
          last_seen_at?: string | null
          live_topic?: string
        }
        Relationships: [
          { foreignKeyName: "share_links_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      sheet_ink: {
        Row: {
          id: number
          sheet_id: number
          page: number
          cid: string
          stroke: Json
          author: string | null
          author_name: string | null
          valid_from: string
          created_at: string
          deleted_from: string | null
          deleted_at: string | null
          deleted_by: string | null
        }
        Insert: {
          id?: number
          sheet_id: number
          page: number
          cid: string
          stroke: Json
          author?: string | null
          author_name?: string | null
          valid_from: string
          created_at?: string
          deleted_from?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
        }
        Update: {
          id?: number
          sheet_id?: number
          page?: number
          cid?: string
          stroke?: Json
          author?: string | null
          author_name?: string | null
          valid_from?: string
          created_at?: string
          deleted_from?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
        }
        Relationships: [
          { foreignKeyName: "sheet_ink_author_fkey"; columns: ["author"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "sheet_ink_deleted_by_fkey"; columns: ["deleted_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "sheet_ink_sheet_id_fkey"; columns: ["sheet_id"]; isOneToOne: false; referencedRelation: "sheet_versions"; referencedColumns: ["id"] },
        ]
      }
      sheet_notes: {
        Row: {
          member_id: string
          key: string
          page: number
          ver: string | null
          song_id: number | null
          strokes: Json
          updated_at: string
          anorm: string | null
        }
        Insert: {
          member_id?: string
          key: string
          page: number
          ver?: string | null
          song_id?: number | null
          strokes?: Json
          updated_at?: string
          anorm?: string | null
        }
        Update: {
          member_id?: string
          key?: string
          page?: number
          ver?: string | null
          song_id?: number | null
          strokes?: Json
          updated_at?: string
          anorm?: string | null
        }
        Relationships: [
          { foreignKeyName: "sheet_notes_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "sheet_notes_song_id_fkey"; columns: ["song_id"]; isOneToOne: false; referencedRelation: "songs"; referencedColumns: ["id"] },
        ]
      }
      sheet_versions: {
        Row: {
          id: number
          song_id: number
          kind: string
          name: string
          key: string | null
          pages: number
          path: string
          size_bytes: number | null
          thumb: string | null
          setlist_id: number | null
          created_by: string | null
          created_at: string
          base_id: number | null
          medley_id: number | null
          added_for: string | null
        }
        Insert: {
          id?: number
          song_id: number
          kind?: string
          name: string
          key?: string | null
          pages: number
          path: string
          size_bytes?: number | null
          thumb?: string | null
          setlist_id?: number | null
          created_by?: string | null
          created_at?: string
          base_id?: number | null
          medley_id?: number | null
          added_for?: string | null
        }
        Update: {
          id?: number
          song_id?: number
          kind?: string
          name?: string
          key?: string | null
          pages?: number
          path?: string
          size_bytes?: number | null
          thumb?: string | null
          setlist_id?: number | null
          created_by?: string | null
          created_at?: string
          base_id?: number | null
          medley_id?: number | null
          added_for?: string | null
        }
        Relationships: [
          { foreignKeyName: "sheet_versions_added_for_fkey"; columns: ["added_for"]; isOneToOne: false; referencedRelation: "services"; referencedColumns: ["id"] },
          { foreignKeyName: "sheet_versions_base_id_fkey"; columns: ["base_id"]; isOneToOne: false; referencedRelation: "sheet_versions"; referencedColumns: ["id"] },
          { foreignKeyName: "sheet_versions_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "sheet_versions_medley_id_fkey"; columns: ["medley_id"]; isOneToOne: false; referencedRelation: "medleys"; referencedColumns: ["id"] },
          { foreignKeyName: "sheet_versions_setlist_fkey"; columns: ["setlist_id"]; isOneToOne: false; referencedRelation: "setlists"; referencedColumns: ["id"] },
          { foreignKeyName: "sheet_versions_song_id_fkey"; columns: ["song_id"]; isOneToOne: false; referencedRelation: "songs"; referencedColumns: ["id"] },
        ]
      }
      song_aliases: {
        Row: {
          norm: string
          song_id: number
          label: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          norm: string
          song_id: number
          label?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          norm?: string
          song_id?: number
          label?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "song_aliases_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "song_aliases_song_id_fkey"; columns: ["song_id"]; isOneToOne: false; referencedRelation: "songs"; referencedColumns: ["id"] },
        ]
      }
      song_refs: {
        Row: {
          song_id: number
          youtube_id: string
          start_sec: number
          end_sec: number | null
          updated_at: string
        }
        Insert: {
          song_id: number
          youtube_id: string
          start_sec?: number
          end_sec?: number | null
          updated_at?: string
        }
        Update: {
          song_id?: number
          youtube_id?: string
          start_sec?: number
          end_sec?: number | null
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "song_refs_song_id_fkey"; columns: ["song_id"]; isOneToOne: false; referencedRelation: "songs"; referencedColumns: ["id"] },
        ]
      }
      songs: {
        Row: {
          id: number
          title: string
          norm: string
          main_key: string | null
          memo: string | null
          created_at: string
          updated_at: string
          team_sec: number | null
          team_bpm: number | null
          team_meter: string | null
        }
        Insert: {
          id?: number
          title: string
          norm: string
          main_key?: string | null
          memo?: string | null
          created_at?: string
          updated_at?: string
          team_sec?: number | null
          team_bpm?: number | null
          team_meter?: string | null
        }
        Update: {
          id?: number
          title?: string
          norm?: string
          main_key?: string | null
          memo?: string | null
          created_at?: string
          updated_at?: string
          team_sec?: number | null
          team_bpm?: number | null
          team_meter?: string | null
        }
        Relationships: []
      }
      stage_eval_items: {
        Row: {
          stage_id: string
          code: string
          area: string
          label: string
          sort_order: number
          hidden_at: string | null
        }
        Insert: {
          stage_id: string
          code: string
          area: string
          label: string
          sort_order: number
          hidden_at?: string | null
        }
        Update: {
          stage_id?: string
          code?: string
          area?: string
          label?: string
          sort_order?: number
          hidden_at?: string | null
        }
        Relationships: [
          { foreignKeyName: "stage_eval_items_stage_id_fkey"; columns: ["stage_id"]; isOneToOne: false; referencedRelation: "posting_stages"; referencedColumns: ["id"] },
        ]
      }
      team_meetings: {
        Row: {
          id: string
          meeting_date: string
          title: string
          note: string | null
          created_at: string
          meeting_status: string
          updated_at: string
          practice_start: string | null
          practice_end: string | null
          practice_cancelled: boolean
        }
        Insert: {
          id?: string
          meeting_date: string
          title?: string
          note?: string | null
          created_at?: string
          meeting_status?: string
          updated_at?: string
          practice_start?: string | null
          practice_end?: string | null
          practice_cancelled?: boolean
        }
        Update: {
          id?: string
          meeting_date?: string
          title?: string
          note?: string | null
          created_at?: string
          meeting_status?: string
          updated_at?: string
          practice_start?: string | null
          practice_end?: string | null
          practice_cancelled?: boolean
        }
        Relationships: []
      }
      team_settings: {
        Row: {
          id: number
          sat_practice_start: string
          sat_practice_end: string
          sunday_start: string
          sunday_end: string
          rec_order: string[]
          rec_basis: string
          updated_at: string
          resend_warn_hours: number
          forecast: Json | null
          conti: Json | null
          lineup_cutover: string
          reason_tags: string[] | null
          remove_reasons: string[] | null
          exit_reasons: Json | null
          streak_limit: number | null
          flow_default: string[] | null
          worship_dow: number
          worship_name: string
          features: Json
        }
        Insert: {
          id?: number
          sat_practice_start?: string
          sat_practice_end?: string
          sunday_start?: string
          sunday_end?: string
          rec_order?: string[]
          rec_basis?: string
          updated_at?: string
          resend_warn_hours?: number
          forecast?: Json | null
          conti?: Json | null
          lineup_cutover?: string
          reason_tags?: string[] | null
          remove_reasons?: string[] | null
          exit_reasons?: Json | null
          streak_limit?: number | null
          flow_default?: string[] | null
          worship_dow?: number
          worship_name?: string
          features?: Json
        }
        Update: {
          id?: number
          sat_practice_start?: string
          sat_practice_end?: string
          sunday_start?: string
          sunday_end?: string
          rec_order?: string[]
          rec_basis?: string
          updated_at?: string
          resend_warn_hours?: number
          forecast?: Json | null
          conti?: Json | null
          lineup_cutover?: string
          reason_tags?: string[] | null
          remove_reasons?: string[] | null
          exit_reasons?: Json | null
          streak_limit?: number | null
          flow_default?: string[] | null
          worship_dow?: number
          worship_name?: string
          features?: Json
        }
        Relationships: []
      }
      trainee_postpones: {
        Row: {
          id: number
          application_id: string
          from_week: number
          weeks: number
          reason: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: number
          application_id: string
          from_week: number
          weeks?: number
          reason?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: number
          application_id?: string
          from_week?: number
          weeks?: number
          reason?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "trainee_postpones_application_id_fkey"; columns: ["application_id"]; isOneToOne: false; referencedRelation: "applications"; referencedColumns: ["id"] },
          { foreignKeyName: "trainee_postpones_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      trainee_weeks: {
        Row: {
          application_id: string
          week: number
          leader_id: string | null
          sat_attended: boolean | null
          sun_attended: boolean | null
          note: string | null
          updated_by: string | null
          updated_at: string
          values: Json
        }
        Insert: {
          application_id: string
          week: number
          leader_id?: string | null
          sat_attended?: boolean | null
          sun_attended?: boolean | null
          note?: string | null
          updated_by?: string | null
          updated_at?: string
          values?: Json
        }
        Update: {
          application_id?: string
          week?: number
          leader_id?: string | null
          sat_attended?: boolean | null
          sun_attended?: boolean | null
          note?: string | null
          updated_by?: string | null
          updated_at?: string
          values?: Json
        }
        Relationships: [
          { foreignKeyName: "trainee_weeks_application_id_fkey"; columns: ["application_id"]; isOneToOne: false; referencedRelation: "applications"; referencedColumns: ["id"] },
          { foreignKeyName: "trainee_weeks_leader_id_fkey"; columns: ["leader_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "trainee_weeks_updated_by_fkey"; columns: ["updated_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      video_songs: {
        Row: {
          video_id: string
          song_id: number
          start_sec: number
          end_sec: number | null
          medley: boolean
          located: boolean
          seg: string
          grp: string | null
          grp_sec: number | null
        }
        Insert: {
          video_id: string
          song_id: number
          start_sec?: number
          end_sec?: number | null
          medley?: boolean
          located?: boolean
          seg?: string
          grp?: string | null
          grp_sec?: number | null
        }
        Update: {
          video_id?: string
          song_id?: number
          start_sec?: number
          end_sec?: number | null
          medley?: boolean
          located?: boolean
          seg?: string
          grp?: string | null
          grp_sec?: number | null
        }
        Relationships: [
          { foreignKeyName: "video_songs_song_id_fkey"; columns: ["song_id"]; isOneToOne: false; referencedRelation: "songs"; referencedColumns: ["id"] },
          { foreignKeyName: "video_songs_video_id_fkey"; columns: ["video_id"]; isOneToOne: false; referencedRelation: "worship_videos"; referencedColumns: ["id"] },
        ]
      }
      video_sync: {
        Row: {
          id: number
          playlist: string
          page_token: string | null
          pending: boolean
          full_done: boolean
          last_run: string | null
          last_day: string | null
          last_result: Json | null
          rule_ver: number
        }
        Insert: {
          id?: number
          playlist?: string
          page_token?: string | null
          pending?: boolean
          full_done?: boolean
          last_run?: string | null
          last_day?: string | null
          last_result?: Json | null
          rule_ver?: number
        }
        Update: {
          id?: number
          playlist?: string
          page_token?: string | null
          pending?: boolean
          full_done?: boolean
          last_run?: string | null
          last_day?: string | null
          last_result?: Json | null
          rule_ver?: number
        }
        Relationships: []
      }
      viewer_orders: {
        Row: {
          member_id: string
          scope: string
          keys: string[]
          base: string[] | null
          updated_at: string
        }
        Insert: {
          member_id?: string
          scope: string
          keys: string[]
          base?: string[] | null
          updated_at?: string
        }
        Update: {
          member_id?: string
          scope?: string
          keys?: string[]
          base?: string[] | null
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "viewer_orders_member_id_fkey"; columns: ["member_id"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
        ]
      }
      worship_proc: {
        Row: {
          id: number
          kind: string
          title: string
          key: string | null
          path: string | null
          pages: number | null
          images: string[] | null
          start_date: string
          created_by: string | null
          created_at: string
          removed: boolean
          bpm: number | null
          meter: string | null
        }
        Insert: {
          id?: number
          kind: string
          title: string
          key?: string | null
          path?: string | null
          pages?: number | null
          images?: string[] | null
          start_date?: string
          created_by?: string | null
          created_at?: string
          removed?: boolean
          bpm?: number | null
          meter?: string | null
        }
        Update: {
          id?: number
          kind?: string
          title?: string
          key?: string | null
          path?: string | null
          pages?: number | null
          images?: string[] | null
          start_date?: string
          created_by?: string | null
          created_at?: string
          removed?: boolean
          bpm?: number | null
          meter?: string | null
        }
        Relationships: [
          { foreignKeyName: "worship_proc_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "members"; referencedColumns: ["id"] },
          { foreignKeyName: "worship_proc_kind_fkey"; columns: ["kind"]; isOneToOne: false; referencedRelation: "proc_kinds"; referencedColumns: ["code"] },
        ]
      }
      worship_videos: {
        Row: {
          id: string
          title: string
          description: string
          published_at: string | null
          duration_sec: number | null
          service_date: string | null
          date_src: string | null
          status: string
          reasons: string[]
          skip_why: string | null
          marks: Json
          leaders_said: string[]
          pinned: boolean
          dismissed: boolean
          linked_at: string | null
          checked_at: string
          created_at: string
        }
        Insert: {
          id: string
          title?: string
          description?: string
          published_at?: string | null
          duration_sec?: number | null
          service_date?: string | null
          date_src?: string | null
          status?: string
          reasons?: string[]
          skip_why?: string | null
          marks?: Json
          leaders_said?: string[]
          pinned?: boolean
          dismissed?: boolean
          linked_at?: string | null
          checked_at?: string
          created_at?: string
        }
        Update: {
          id?: string
          title?: string
          description?: string
          published_at?: string | null
          duration_sec?: number | null
          service_date?: string | null
          date_src?: string | null
          status?: string
          reasons?: string[]
          skip_why?: string | null
          marks?: Json
          leaders_said?: string[]
          pinned?: boolean
          dismissed?: boolean
          linked_at?: string | null
          checked_at?: string
          created_at?: string
        }
        Relationships: []
      }
      yt_videos: {
        Row: {
          id: string
          duration_sec: number | null
          title: string | null
          fetched_at: string
        }
        Insert: {
          id: string
          duration_sec?: number | null
          title?: string | null
          fetched_at?: string
        }
        Update: {
          id?: string
          duration_sec?: number | null
          title?: string | null
          fetched_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      attendance_rates: {
        Row: {
          member_id: string | null
          name: string | null
          main_position: string | null
          recorded: number | null
          attended: number | null
          rate: number | null
          practice_late: number | null
          rehearsal_late: number | null
        }
        Insert: {
          member_id?: string | null
          name?: string | null
          main_position?: string | null
          recorded?: number | null
          attended?: number | null
          rate?: number | null
          practice_late?: number | null
          rehearsal_late?: number | null
        }
        Update: {
          member_id?: string | null
          name?: string | null
          main_position?: string | null
          recorded?: number | null
          attended?: number | null
          rate?: number | null
          practice_late?: number | null
          rehearsal_late?: number | null
        }
        Relationships: []
      }
      availability_summary: {
        Row: {
          date: string | null
          kind: string | null
          main_position: string | null
          available_count: number | null
          unavailable_count: number | null
        }
        Insert: {
          date?: string | null
          kind?: string | null
          main_position?: string | null
          available_count?: number | null
          unavailable_count?: number | null
        }
        Update: {
          date?: string | null
          kind?: string | null
          main_position?: string | null
          available_count?: number | null
          unavailable_count?: number | null
        }
        Relationships: []
      }
      published_lineups: {
        Row: {
          service_date: string | null
          note: string | null
          sort_order: number | null
          position_code: string | null
          position_name: string | null
          slot: number | null
          member_id: string | null
          member_name: string | null
          is_singer_leader: boolean | null
          is_band_master: boolean | null
          service_id: string | null
          ministry_id: string | null
          ministry_name: string | null
          label: string | null
          start_time: string | null
          end_time: string | null
          is_guest: boolean | null
        }
        Insert: {
          service_date?: string | null
          note?: string | null
          sort_order?: number | null
          position_code?: string | null
          position_name?: string | null
          slot?: number | null
          member_id?: string | null
          member_name?: string | null
          is_singer_leader?: boolean | null
          is_band_master?: boolean | null
          service_id?: string | null
          ministry_id?: string | null
          ministry_name?: string | null
          label?: string | null
          start_time?: string | null
          end_time?: string | null
          is_guest?: boolean | null
        }
        Update: {
          service_date?: string | null
          note?: string | null
          sort_order?: number | null
          position_code?: string | null
          position_name?: string | null
          slot?: number | null
          member_id?: string | null
          member_name?: string | null
          is_singer_leader?: boolean | null
          is_band_master?: boolean | null
          service_id?: string | null
          ministry_id?: string | null
          ministry_name?: string | null
          label?: string | null
          start_time?: string | null
          end_time?: string | null
          is_guest?: boolean | null
        }
        Relationships: []
      }
    }
    Functions: {
      _settings_put: { Args: { p_tbl: string; p_pk: string[]; p_rows: Json; p_missing: string }; Returns: number }
      add_medley_original: { Args: { p_medley: number; p_key: string; p_name: string; p_path: string; p_pages: number; p_size: number; p_thumb: string }; Returns: number }
      add_original_sheet: { Args: { p_song: number; p_key: string; p_name: string; p_path: string; p_pages: number; p_size: number; p_thumb: string }; Returns: number }
      add_song: { Args: { p_title: string }; Returns: number }
      add_song_sheet: { Args: { p_service: string; p_song: number; p_medley: number; p_name: string; p_key: string; p_path: string; p_pages: number; p_size: number; p_thumb: string }; Returns: any }
      advance_application: { Args: { p_id: string; p_to: string; p_reason?: string; p_interview_at?: string; p_interview_place?: string }; Returns: undefined }
      audit_mine_last: { Args: Record<PropertyKey, never>; Returns: number }
      audit_mine_since: { Args: { p_after: number }; Returns: { id: number; tbl: string; op: string; label: string; ok: boolean }[] }
      audit_undo_ok: { Args: { p_tbl: string; p_op: string; p_changed?: string[] }; Returns: boolean }
      availability_month: { Args: { d: string; k: string }; Returns: string }
      backup_add_custom: { Args: { p_title: string; p_key: string; p_code: string; p_images: string[]; p_topic?: number }; Returns: any }
      backup_book_save: { Args: { p_label: string; p_path: string; p_pages: number; p_size: number; p_topics: Json; p_songs: Json }; Returns: any }
      backup_code_used: { Args: { p_code: string; p_except: number }; Returns: boolean }
      backup_confirm: { Args: Record<PropertyKey, never>; Returns: any }
      backup_confirmed: { Args: Record<PropertyKey, never>; Returns: boolean }
      backup_counts: { Args: Record<PropertyKey, never>; Returns: any }
      backup_counts_admin: { Args: Record<PropertyKey, never>; Returns: any }
      backup_ctx_service: { Args: Record<PropertyKey, never>; Returns: string }
      backup_delete_custom: { Args: { p_id: number }; Returns: any }
      backup_edit_custom: { Args: { p_id: number; p_title: string; p_key: string; p_topic: number; p_code: string; p_images?: string[] }; Returns: any }
      backup_service_pick: { Args: Record<PropertyKey, never>; Returns: string }
      backup_state_live: { Args: Record<PropertyKey, never>; Returns: any }
      backup_status: { Args: Record<PropertyKey, never>; Returns: any }
      backup_update: { Args: { p: Json }; Returns: any }
      can_add_song: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_control_metro: { Args: { p_service: string }; Returns: boolean }
      can_cue: { Args: { p_service: string }; Returns: boolean }
      can_edit_conti: { Args: { p_service: string }; Returns: boolean }
      can_edit_sheets: { Args: { p_service: string }; Returns: boolean }
      can_ink_sheets: { Args: { p_service: string }; Returns: boolean }
      can_lead_backup: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_upload_object: { Args: { p_name: string }; Returns: boolean }
      can_upload_sheet: { Args: Record<PropertyKey, never>; Returns: boolean }
      cancel_application: { Args: { p_phone: string; p_code: string }; Returns: any }
      cancel_meeting_absence: { Args: { p_date: string }; Returns: any }
      claim_notify: { Args: { p_key: string }; Returns: boolean }
      close_poll: { Args: { p_poll: number }; Returns: any }
      communion_on: { Args: { p_date: string }; Returns: boolean }
      conti_deadline: { Args: { p_service: string }; Returns: string }
      conti_one: { Args: { p_service: string }; Returns: any }
      conti_share_links: { Args: { p_service: string }; Returns: any }
      conti_target: { Args: { p_service: string }; Returns: number }
      conti_week: { Args: { p_from: string; p_to: string }; Returns: any }
      convert_plus_song: { Args: { p_song: number; p_parts: Json }; Returns: any }
      decide_practice: { Args: { p_date: string; p_decision: string; p_sun_start?: string; p_sun_end?: string }; Returns: any }
      delete_medley: { Args: { p_id: number }; Returns: any }
      delete_sheet: { Args: { p_id: number; p_service?: string; p_dry?: boolean }; Returns: any }
      demo_set_stage: { Args: { p_id: string; p_stage: string; p_reason?: string; p_interview_at?: string; p_place?: string; p_changed_at?: string }; Returns: undefined }
      edit_sheet: { Args: { p_id: number; p_name: string; p_delete?: boolean }; Returns: any }
      exit_reasons_ok: { Args: { j: Json }; Returns: boolean }
      flow_default_ok: { Args: { p: string[] }; Returns: boolean }
      flow_ok: { Args: { p: string[] }; Returns: boolean }
      has_communion: { Args: { p_service: string }; Returns: boolean }
      has_entrance: { Args: { p_service: string }; Returns: boolean }
      has_part: { Args: { p_part: string }; Returns: boolean }
      history_bundle: { Args: Record<PropertyKey, never>; Returns: any }
      import_settings: { Args: { p: Json }; Returns: any }
      ink_put: { Args: { p_service: string; p_target: string; p_ver: string; p_ops: Json }; Returns: any }
      is_active_member: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_band_member: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_band_of: { Args: { p_service: string }; Returns: boolean }
      is_member: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_month_open: { Args: { d: string }; Returns: boolean }
      is_month_open_for: { Args: { d: string; k: string }; Returns: boolean }
      is_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_week_row: { Args: { d: string }; Returns: boolean }
      is_worship_day: { Args: { d: string }; Returns: boolean }
      is_worship_service: { Args: { p_service: string }; Returns: boolean }
      jnull: { Args: { v: Json }; Returns: any }
      kst_today: { Args: Record<PropertyKey, never>; Returns: string }
      lineup_cutover: { Args: Record<PropertyKey, never>; Returns: string }
      lineup_rows: { Args: Record<PropertyKey, never>; Returns: any }
      link_lineup_history: { Args: Record<PropertyKey, never>; Returns: any }
      live_member_table: { Args: { t: string }; Returns: boolean }
      mark_notifications_read: { Args: { p_ids?: number[] }; Returns: undefined }
      medley_list: { Args: Record<PropertyKey, never>; Returns: any }
      medley_sheets: { Args: { p_ids: number[] }; Returns: any }
      meeting_report_until: { Args: { p_date: string }; Returns: string }
      meter_ok: { Args: { p: string }; Returns: boolean }
      metro_now: { Args: Record<PropertyKey, never>; Returns: number }
      metro_set: { Args: { p_service: string; p: Json }; Returns: any }
      ministry_poll_open_for_me: { Args: { p_ministry: string }; Returns: boolean }
      ministry_service_open: { Args: { p_service: string }; Returns: boolean }
      ministry_targeted: { Args: { p_ministry: string }; Returns: boolean }
      move_eval_stage: { Args: { p_id: string; p_stage_id: string; p_at?: string; p_place?: string; p_result?: string; p_condition?: string }; Returns: undefined }
      my_parts: { Args: Record<PropertyKey, never>; Returns: string[] }
      my_trainee_plan: { Args: Record<PropertyKey, never>; Returns: any }
      my_trainee_postpones: { Args: Record<PropertyKey, never>; Returns: { from_week: number; weeks: number }[] }
      occ_map_ok: { Args: { j: Json }; Returns: boolean }
      occasions_of: { Args: { p_service: string }; Returns: string[] }
      occasions_on: { Args: { p_date: string }; Returns: string[] }
      ops_secret_list: { Args: Record<PropertyKey, never>; Returns: any }
      ops_secret_set: { Args: { p_name: string; p_value: string; p_note?: string }; Returns: any }
      paths_ok: { Args: { p_paths: string[]; p_prefix: string }; Returns: boolean }
      pledge_new: { Args: { p_body: string }; Returns: string }
      plus_song_candidates: { Args: Record<PropertyKey, never>; Returns: any }
      poll_ends_at: { Args: { p: unknown }; Returns: string }
      poll_targeted: { Args: { p_notification: number }; Returns: boolean }
      poll_view: { Args: { p_poll: number }; Returns: any }
      poll_views: { Args: { p_ids?: number[] }; Returns: any }
      practice_answer_open: { Args: { p_practice: string }; Returns: boolean }
      practice_vote_board: { Args: { p_dates: string[] }; Returns: any }
      pray: { Args: Record<PropertyKey, never>; Returns: any }
      prayer_rows: { Args: { p_from?: string }; Returns: { id: number; member_id: string; author_id: string; body: string; urgent: boolean; week_of: string; created_at: string; updated_at: string; hidden_at: string; hidden_by: string; anon: boolean; mine: boolean; share: boolean }[] }
      prayer_share: { Args: { p_id: number; p_share: boolean }; Returns: boolean }
      prayer_status: { Args: { p_from?: string }; Returns: any }
      prayer_week: { Args: { ts?: string }; Returns: string }
      proc_list: { Args: { p_date: string; p_communion: boolean }; Returns: any }
      proc_list_occ: { Args: { p_date: string; p_occ: string[] }; Returns: any }
      proc_on: { Args: { p_date: string }; Returns: any }
      purge_closed_applications: { Args: Record<PropertyKey, never>; Returns: number }
      purgeable_applications: { Args: Record<PropertyKey, never>; Returns: { id: string; name: string; closed_reason: string; closed_at: string }[] }
      reason_tag_list: { Args: Record<PropertyKey, never>; Returns: string[] }
      remove_push_subscription: { Args: { p_endpoint: string }; Returns: undefined }
      report_meeting_absence: { Args: { p_date: string; p_tag: string; p_reason: string }; Returns: any }
      reset_team_data: { Args: Record<PropertyKey, never>; Returns: undefined }
      restore_audit: { Args: { p_id: number }; Returns: any }
      rule_hits: { Args: { r: Json; d: string }; Returns: boolean }
      rule_ok: { Args: { r: Json }; Returns: boolean }
      save_fields: { Args: { p_table: string; p_key: Json; p_before: Json; p_after: Json }; Returns: any }
      save_medley: { Args: { p_id: number; p_data: Json; p_service?: string }; Returns: any }
      save_member: { Args: { p_id: string; p_before: Json; p_after: Json }; Returns: any }
      save_push_subscription: { Args: { p_endpoint: string; p_p256dh: string; p_auth: string; p_ua?: string }; Returns: undefined }
      save_setlist: { Args: { p_service: string; p_data: Json; p_publish: boolean; p_base?: number }; Returns: any }
      save_setlist_sheets: { Args: { p_service: string; p_data: Json; p_base: number }; Returns: any }
      save_trainee_week: { Args: { p_application_id: string; p_week: number; p_before: Json; p_after: Json }; Returns: any }
      serve_off: { Args: Record<PropertyKey, never>; Returns: boolean }
      set_bpm: { Args: { p_service: string; p_ord: number; p_bpm: number; p_meter: string }; Returns: any }
      set_communion: { Args: { p_service: string; p_on: boolean }; Returns: boolean }
      set_conti_meta: { Args: { p_service: string; p_deadline: string; p_target: number }; Returns: any }
      set_entrance: { Args: { p_service: string; p_on: boolean }; Returns: boolean }
      set_flow: { Args: { p_service: string; p_flow: string[] }; Returns: any }
      set_item_bpm: { Args: { p_service: string; p_target: string; p_bpm: number; p_meter: string }; Returns: any }
      set_medley_refs: { Args: { p_id: number; p_refs: Json }; Returns: any }
      set_occasion: { Args: { p_service: string; p_code: string; p_on: boolean }; Returns: string[] }
      set_video_playlist: { Args: { p_playlist: string }; Returns: undefined }
      settings_fresh: { Args: Record<PropertyKey, never>; Returns: boolean }
      share_live_payload: { Args: { l: unknown }; Returns: any }
      sheet_fork: { Args: { p_service: string; p_ord: number; p_name: string }; Returns: any }
      sheet_in_service: { Args: { p_service: string; p_sheet: number }; Returns: boolean }
      sheet_ink_put: { Args: { p_service: string; p_sheet: number; p_ops: Json }; Returns: any }
      song_sheets: { Args: { p_songs: number[] }; Returns: any }
      start_member_direct: { Args: { p_application_id: string; p_user_id: string; p_main_position: string; p_result?: string; p_condition?: string }; Returns: undefined }
      start_rejoin: { Args: { p_application_id: string; p_user_id: string; p_main_position: string }; Returns: undefined }
      start_trainee: { Args: { p_application_id: string; p_user_id: string; p_main_position: string; p_start: string; p_result: string; p_condition: string }; Returns: undefined }
      team_roster: { Args: Record<PropertyKey, never>; Returns: { id: string; name: string; main_position: string; status: string }[] }
      text_list_ok: { Args: { a: string[]; n: number; len: number }; Returns: boolean }
      trainee_weeks_of: { Args: { p_application_id: string }; Returns: number }
      undo_audit: { Args: { p_ids: number[] }; Returns: any }
      video_bundle: { Args: Record<PropertyKey, never>; Returns: any }
      vote: { Args: { p_poll: number; p_options: number[] }; Returns: any }
      worship_dow: { Args: Record<PropertyKey, never>; Returns: number }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
