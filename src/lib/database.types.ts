
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ad_templates": {
                  Row: {
                    "body": string,"platform": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"platform": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "body"?: string,"platform"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ad_templates_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"advertising_records": {
                  Row: {
                    "ad_price": number | null,"created_at": string,"expires_on": string | null,"id": string,"listing_id": string,"platform": string,"published_on": string | null,"status": string,"updated_at": string,"url": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_price"?: number | null,"created_at"?: string,"expires_on"?: string | null,"id"?: string,"listing_id": string,"platform": string,"published_on"?: string | null,"status": string,"updated_at"?: string,"url"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "ad_price"?: number | null,"created_at"?: string,"expires_on"?: string | null,"id"?: string,"listing_id"?: string,"platform"?: string,"published_on"?: string | null,"status"?: string,"updated_at"?: string,"url"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "advertising_records_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "master_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "advertising_records_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "radar_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "advertising_records_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"agents": {
                  Row: {
                    "note": string,"phone_key": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "note": string,"phone_key": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "note"?: string,"phone_key"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agents_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"assistant_ads": {
                  Row: {
                    "ad_id": string,"chats": number,"created_at": string,"headline": string | null,"id": string,"use": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_id": string,"chats"?: number,"created_at"?: string,"headline"?: string | null,"id"?: string,"use"?: string,"user_id"?: string
                  }
                  Update: {
                    "ad_id"?: string,"chats"?: number,"created_at"?: string,"headline"?: string | null,"id"?: string,"use"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_ads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"assistant_blocked": {
                  Row: {
                    "contact": string,"created_at": string,"id": string,"phone": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact": string,"created_at"?: string,"id"?: string,"phone"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "contact"?: string,"created_at"?: string,"id"?: string,"phone"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_blocked_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"assistant_chats": {
                  Row: {
                    "ad_id": string,"appointment": string,"claimed_id": string | null,"click_id": string | null,"contact": string,"created_at": string,"facts": NonNullable<Json>,"handler": string,"handler_reason": string | null,"id": string,"last_in_at": string,"last_in_id": string | null,"lead_id": string | null,"name": string | null,"note": string | null,"number_id": string,"phone": string | null,"score": string | null,"stage": string,"user_id": string,"written": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_id": string,"appointment"?: string,"claimed_id"?: string | null,"click_id"?: string | null,"contact": string,"created_at"?: string,"facts"?: NonNullable<Json>,"handler"?: string,"handler_reason"?: string | null,"id"?: string,"last_in_at": string,"last_in_id"?: string | null,"lead_id"?: string | null,"name"?: string | null,"note"?: string | null,"number_id": string,"phone"?: string | null,"score"?: string | null,"stage"?: string,"user_id"?: string,"written"?: NonNullable<Json>
                  }
                  Update: {
                    "ad_id"?: string,"appointment"?: string,"claimed_id"?: string | null,"click_id"?: string | null,"contact"?: string,"created_at"?: string,"facts"?: NonNullable<Json>,"handler"?: string,"handler_reason"?: string | null,"id"?: string,"last_in_at"?: string,"last_in_id"?: string | null,"lead_id"?: string | null,"name"?: string | null,"note"?: string | null,"number_id"?: string,"phone"?: string | null,"score"?: string | null,"stage"?: string,"user_id"?: string,"written"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_chats_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "assistant_chats_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "assistant_chats_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"assistant_messages": {
                  Row: {
                    "answers_id": string | null,"at": string,"author": string,"body": string | null,"chat_id": string,"id": string,"media": string | null,"state": string,"user_id": string,"wa_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answers_id"?: string | null,"at"?: string,"author": string,"body"?: string | null,"chat_id": string,"id"?: string,"media"?: string | null,"state": string,"user_id"?: string,"wa_id"?: string | null
                  }
                  Update: {
                    "answers_id"?: string | null,"at"?: string,"author"?: string,"body"?: string | null,"chat_id"?: string,"id"?: string,"media"?: string | null,"state"?: string,"user_id"?: string,"wa_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_messages_chat_id_user_id_fkey"
      columns: ["chat_id","user_id"]
isOneToOne: false
      referencedRelation: "assistant_chats"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "assistant_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"assistant_settings": {
                  Row: {
                    "created_at": string,"last_received_at": string | null,"mode": string,"prompt_version": string,"secret_hash": string,"services": string,"suite_passed": (number)[],"suite_version": string | null,"tested_at": string | null,"tested_version": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"last_received_at"?: string | null,"mode"?: string,"prompt_version": string,"secret_hash": string,"services": string,"suite_passed"?: (number)[],"suite_version"?: string | null,"tested_at"?: string | null,"tested_version"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"last_received_at"?: string | null,"mode"?: string,"prompt_version"?: string,"secret_hash"?: string,"services"?: string,"suite_passed"?: (number)[],"suite_version"?: string | null,"tested_at"?: string | null,"tested_version"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_settings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"board_links": {
                  Row: {
                    "active": boolean,"created_at": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"token": string,"user_id"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "board_links_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"buyer_searches": {
                  Row: {
                    "alerts": boolean,"criteria": NonNullable<Json>,"lead_id": string,"matched_at": string | null,"message": string | null,"seen_at": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alerts"?: boolean,"criteria": NonNullable<Json>,"lead_id": string,"matched_at"?: string | null,"message"?: string | null,"seen_at"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "alerts"?: boolean,"criteria"?: NonNullable<Json>,"lead_id"?: string,"matched_at"?: string | null,"message"?: string | null,"seen_at"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "buyer_searches_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "buyer_searches_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "buyer_searches_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"buyer_shortlist": {
                  Row: {
                    "created_at": string,"lead_id": string,"listing_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"lead_id": string,"listing_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"lead_id"?: string,"listing_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "buyer_shortlist_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "buyer_shortlist_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "buyer_shortlist_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "master_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "buyer_shortlist_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "radar_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "buyer_shortlist_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_events": {
                  Row: {
                    "created_at": string,"demo": boolean,"ends_at": string,"event_type": string,"id": string,"lead_id": string | null,"location": string | null,"notes": string | null,"property_id": string | null,"starts_at": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"demo"?: boolean,"ends_at": string,"event_type": string,"id"?: string,"lead_id"?: string | null,"location"?: string | null,"notes"?: string | null,"property_id"?: string | null,"starts_at": string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"demo"?: boolean,"ends_at"?: string,"event_type"?: string,"id"?: string,"lead_id"?: string | null,"location"?: string | null,"notes"?: string | null,"property_id"?: string | null,"starts_at"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_events_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "calendar_events_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "calendar_events_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "calendar_events_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "calendar_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"deal_alerts": {
                  Row: {
                    "created_at": string,"deal_id": string,"id": string,"kind": string,"price": number,"read_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deal_id": string,"id"?: string,"kind": string,"price": number,"read_at"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"deal_id"?: string,"id"?: string,"kind"?: string,"price"?: number,"read_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deal_alerts_deal_id_user_id_fkey"
      columns: ["deal_id","user_id"]
isOneToOne: false
      referencedRelation: "deal_grades"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "deal_alerts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"deal_grades": {
                  Row: {
                    "analysed_at": string,"analysis": NonNullable<Json>,"ask_discount": number | null,"ask_median": number | null,"cheapest": boolean,"confidence": string,"created_at": string,"drops": number,"facts": NonNullable<Json>,"first_posted": string,"first_price": number,"gone_at": string | null,"grade": string,"id": string,"last_grade": string | null,"last_price": number | null,"market_type": string | null,"own_grade": string | null,"posted_at": string,"prev_grade": string | null,"price": number,"project_key": string,"sale_discount": number | null,"sale_value": number | null,"saved": boolean,"state": string | null,"title": string,"unit_key": string,"url": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "analysed_at"?: string,"analysis": NonNullable<Json>,"ask_discount"?: number | null,"ask_median"?: number | null,"cheapest"?: boolean,"confidence": string,"created_at"?: string,"drops"?: number,"facts": NonNullable<Json>,"first_posted": string,"first_price": number,"gone_at"?: string | null,"grade": string,"id"?: string,"last_grade"?: string | null,"last_price"?: number | null,"market_type"?: string | null,"own_grade"?: string | null,"posted_at": string,"prev_grade"?: string | null,"price": number,"project_key"?: string,"sale_discount"?: number | null,"sale_value"?: number | null,"saved"?: boolean,"state"?: string | null,"title": string,"unit_key": string,"url"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "analysed_at"?: string,"analysis"?: NonNullable<Json>,"ask_discount"?: number | null,"ask_median"?: number | null,"cheapest"?: boolean,"confidence"?: string,"created_at"?: string,"drops"?: number,"facts"?: NonNullable<Json>,"first_posted"?: string,"first_price"?: number,"gone_at"?: string | null,"grade"?: string,"id"?: string,"last_grade"?: string | null,"last_price"?: number | null,"market_type"?: string | null,"own_grade"?: string | null,"posted_at"?: string,"prev_grade"?: string | null,"price"?: number,"project_key"?: string,"sale_discount"?: number | null,"sale_value"?: number | null,"saved"?: boolean,"state"?: string | null,"title"?: string,"unit_key"?: string,"url"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deal_grades_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"deal_history": {
                  Row: {
                    "ask_median": number | null,"confidence": string | null,"created_at": string,"dated": string,"deal_id": string,"grade": string | null,"id": string,"price": number,"sale_value": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ask_median"?: number | null,"confidence"?: string | null,"created_at"?: string,"dated": string,"deal_id": string,"grade"?: string | null,"id"?: string,"price": number,"sale_value"?: number | null,"user_id"?: string
                  }
                  Update: {
                    "ask_median"?: number | null,"confidence"?: string | null,"created_at"?: string,"dated"?: string,"deal_id"?: string,"grade"?: string | null,"id"?: string,"price"?: number,"sale_value"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deal_history_deal_id_user_id_fkey"
      columns: ["deal_id","user_id"]
isOneToOne: false
      referencedRelation: "deal_grades"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "deal_history_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"deals": {
                  Row: {
                    "created_at": string,"demo": boolean,"grp": string,"id": string,"lead_id": string | null,"listing_id": string,"score": number,"status": string,"updated_at": string,"user_id": string,"wanted_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"demo"?: boolean,"grp": string,"id"?: string,"lead_id"?: string | null,"listing_id": string,"score": number,"status"?: string,"updated_at"?: string,"user_id"?: string,"wanted_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"demo"?: boolean,"grp"?: string,"id"?: string,"lead_id"?: string | null,"listing_id"?: string,"score"?: number,"status"?: string,"updated_at"?: string,"user_id"?: string,"wanted_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "deals_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "deals_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "deals_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "master_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "deals_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "radar_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "deals_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deals_wanted_id_user_id_fkey"
      columns: ["wanted_id","user_id"]
isOneToOne: false
      referencedRelation: "wanted_posts"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"follow_up_tasks": {
                  Row: {
                    "code": string,"completed_at": string | null,"created_at": string,"demo": boolean,"description": string | null,"due_at": string,"id": string,"lead_id": string | null,"priority": string,"property_id": string | null,"status": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"completed_at"?: string | null,"created_at"?: string,"demo"?: boolean,"description"?: string | null,"due_at": string,"id"?: string,"lead_id"?: string | null,"priority"?: string,"property_id"?: string | null,"status"?: string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "code"?: string,"completed_at"?: string | null,"created_at"?: string,"demo"?: boolean,"description"?: string | null,"due_at"?: string,"id"?: string,"lead_id"?: string | null,"priority"?: string,"property_id"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "follow_up_tasks_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "follow_up_tasks_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "follow_up_tasks_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "follow_up_tasks_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "follow_up_tasks_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"import_jobs": {
                  Row: {
                    "added": number,"created_at": string,"failed": number,"file_name": string,"forwarded": number,"id": string,"irrelevant": number,"kind": string,"messages": number,"repeated": number,"report": NonNullable<Json>,"source_channel": string | null,"status": string,"updated": number,"user_id": string,"wanted": number
                  }
                  ComputedFields: never
                  Insert: {
                    "added"?: number,"created_at"?: string,"failed"?: number,"file_name": string,"forwarded"?: number,"id"?: string,"irrelevant"?: number,"kind": string,"messages"?: number,"repeated"?: number,"report"?: NonNullable<Json>,"source_channel"?: string | null,"status"?: string,"updated"?: number,"user_id"?: string,"wanted"?: number
                  }
                  Update: {
                    "added"?: number,"created_at"?: string,"failed"?: number,"file_name"?: string,"forwarded"?: number,"id"?: string,"irrelevant"?: number,"kind"?: string,"messages"?: number,"repeated"?: number,"report"?: NonNullable<Json>,"source_channel"?: string | null,"status"?: string,"updated"?: number,"user_id"?: string,"wanted"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "import_jobs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_activities": {
                  Row: {
                    "activity_type": string,"created_at": string,"direction": string | null,"id": string,"is_system": boolean,"lead_id": string,"occurred_at": string,"property_id": string | null,"summary": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_type": string,"created_at"?: string,"direction"?: string | null,"id"?: string,"is_system"?: boolean,"lead_id": string,"occurred_at"?: string,"property_id"?: string | null,"summary": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "activity_type"?: string,"created_at"?: string,"direction"?: string | null,"id"?: string,"is_system"?: boolean,"lead_id"?: string,"occurred_at"?: string,"property_id"?: string | null,"summary"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_activities_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "lead_activities_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "lead_activities_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "lead_activities_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "lead_activities_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_links": {
                  Row: {
                    "active": boolean,"created_at": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"token": string,"user_id"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_links_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_notes": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"lead_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"lead_id": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"lead_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_notes_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "lead_notes_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "lead_notes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "budget_max": number | null,"budget_min": number | null,"category": string,"classification": string,"code": string,"converted_at": string | null,"created_at": string,"demo": boolean,"email": string | null,"financing_status": string | null,"full_name": string,"furnishing_preference": string | null,"id": string,"loan_eligibility": number | null,"move_in_date": string | null,"owner_appointment_at": string | null,"owner_asking_price": number | null,"owner_expected_price": number | null,"owner_outstanding_loan": number | null,"owner_property_address": string | null,"owner_property_type": string | null,"owner_reason": string | null,"owner_urgency": string | null,"owner_valuation_notes": string | null,"phone": string,"phone_normalized": string | null,"preferred_bathrooms": number | null,"preferred_bedrooms": number | null,"preferred_contact": string,"preferred_location": string | null,"preferred_property_type": string | null,"purchase_timeline": string | null,"remarks": string | null,"rental_duration_months": number | null,"search_text": string | null,"source": string,"status": string,"updated_at": string,"user_id": string,"whatsapp": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_max"?: number | null,"budget_min"?: number | null,"category": string,"classification"?: string,"code"?: string,"converted_at"?: string | null,"created_at"?: string,"demo"?: boolean,"email"?: string | null,"financing_status"?: string | null,"full_name": string,"furnishing_preference"?: string | null,"id"?: string,"loan_eligibility"?: number | null,"move_in_date"?: string | null,"owner_appointment_at"?: string | null,"owner_asking_price"?: number | null,"owner_expected_price"?: number | null,"owner_outstanding_loan"?: number | null,"owner_property_address"?: string | null,"owner_property_type"?: string | null,"owner_reason"?: string | null,"owner_urgency"?: string | null,"owner_valuation_notes"?: string | null,"phone": string,"phone_normalized"?: never,"preferred_bathrooms"?: number | null,"preferred_bedrooms"?: number | null,"preferred_contact"?: string,"preferred_location"?: string | null,"preferred_property_type"?: string | null,"purchase_timeline"?: string | null,"remarks"?: string | null,"rental_duration_months"?: number | null,"search_text"?: never,"source"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string,"whatsapp"?: string | null
                  }
                  Update: {
                    "budget_max"?: number | null,"budget_min"?: number | null,"category"?: string,"classification"?: string,"code"?: string,"converted_at"?: string | null,"created_at"?: string,"demo"?: boolean,"email"?: string | null,"financing_status"?: string | null,"full_name"?: string,"furnishing_preference"?: string | null,"id"?: string,"loan_eligibility"?: number | null,"move_in_date"?: string | null,"owner_appointment_at"?: string | null,"owner_asking_price"?: number | null,"owner_expected_price"?: number | null,"owner_outstanding_loan"?: number | null,"owner_property_address"?: string | null,"owner_property_type"?: string | null,"owner_reason"?: string | null,"owner_urgency"?: string | null,"owner_valuation_notes"?: string | null,"phone"?: string,"phone_normalized"?: never,"preferred_bathrooms"?: number | null,"preferred_bedrooms"?: number | null,"preferred_contact"?: string,"preferred_location"?: string | null,"preferred_property_type"?: string | null,"purchase_timeline"?: string | null,"remarks"?: string | null,"rental_duration_months"?: number | null,"search_text"?: never,"source"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string,"whatsapp"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "leads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"listing_sources": {
                  Row: {
                    "created_at": string,"id": string,"import_id": string | null,"listing_id": string,"posted_on": string | null,"source_channel": string | null,"source_key": string,"source_url": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"import_id"?: string | null,"listing_id": string,"posted_on"?: string | null,"source_channel"?: string | null,"source_key": string,"source_url"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"import_id"?: string | null,"listing_id"?: string,"posted_on"?: string | null,"source_channel"?: string | null,"source_key"?: string,"source_url"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "listing_sources_import_id_user_id_fkey"
      columns: ["import_id","user_id"]
isOneToOne: false
      referencedRelation: "import_jobs"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "listing_sources_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "master_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "listing_sources_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "radar_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "listing_sources_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"market_official": {
                  Row: {
                    "checked_at": string,"records": number,"synced_at": string,"user_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_at"?: string,"records": number,"synced_at"?: string,"user_id": string,"version": number
                  }
                  Update: {
                    "checked_at"?: string,"records"?: number,"synced_at"?: string,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "market_official_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"market_records": {
                  Row: {
                    "area": string | null,"area_key": string | null,"built_up_sqft": number | null,"category": string,"created_at": string,"dated": string,"demo": boolean,"district": string | null,"floor_level": string | null,"grp": string | null,"id": string,"import_id": string | null,"land_sqft": number | null,"names": (string)[] | null,"price": number,"road": string | null,"scheme": string | null,"scheme_key": string | null,"shared": boolean,"source": string,"source_key": string,"source_name": string,"source_url": string | null,"state": string,"storeys": number | null,"tenure": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "area"?: string | null,"area_key"?: never,"built_up_sqft"?: number | null,"category": string,"created_at"?: string,"dated": string,"demo"?: boolean,"district"?: string | null,"floor_level"?: string | null,"grp"?: never,"id"?: string,"import_id"?: string | null,"land_sqft"?: number | null,"names"?: never,"price": number,"road"?: string | null,"scheme"?: string | null,"scheme_key"?: never,"shared"?: boolean,"source": string,"source_key": string,"source_name": string,"source_url"?: string | null,"state": string,"storeys"?: number | null,"tenure"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "area"?: string | null,"area_key"?: never,"built_up_sqft"?: number | null,"category"?: string,"created_at"?: string,"dated"?: string,"demo"?: boolean,"district"?: string | null,"floor_level"?: string | null,"grp"?: never,"id"?: string,"import_id"?: string | null,"land_sqft"?: number | null,"names"?: never,"price"?: number,"road"?: string | null,"scheme"?: string | null,"scheme_key"?: never,"shared"?: boolean,"source"?: string,"source_key"?: string,"source_name"?: string,"source_url"?: string | null,"state"?: string,"storeys"?: number | null,"tenure"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "market_records_import_id_user_id_fkey"
      columns: ["import_id","user_id"]
isOneToOne: false
      referencedRelation: "import_jobs"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "market_records_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"master_availability_history": {
                  Row: {
                    "availability": string,"created_at": string,"id": string,"listing_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "availability": string,"created_at"?: string,"id"?: string,"listing_id": string,"user_id"?: string
                  }
                  Update: {
                    "availability"?: string,"created_at"?: string,"id"?: string,"listing_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "master_availability_history_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "master_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_availability_history_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "radar_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_availability_history_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"master_listings": {
                  Row: {
                    "ad_key": string | null,"ad_permission": string,"advertised_market_value": number | null,"agency_name": string | null,"agent_key": string | null,"agent_name": string | null,"agent_phone": string | null,"agent_ren": string | null,"archived": boolean,"area": string | null,"asked_at": string | null,"asking_price": number | null,"availability": string,"bathrooms": number | null,"bedrooms": number | null,"built_up_sqft": number | null,"bumi_status": string | null,"category": string | null,"city": string | null,"coa_status": string,"code": string,"commission": string | null,"condition": string | null,"created_at": string,"demo": boolean,"description": string | null,"district": string | null,"estimated_market_value": number | null,"facing": string | null,"facts_at": string,"floor_level": string | null,"full_address": string | null,"furnishing": string | null,"id": string,"import_id": string | null,"is_favourite": boolean,"kind": string,"land_dimensions": string | null,"land_sqft": number | null,"lease_expiry": number | null,"listed_on": string,"lot_position": string | null,"maintenance_fee": number | null,"maps_url": string | null,"match_keys": (string)[],"negotiable": boolean | null,"offer": string | null,"original_price": number | null,"owner_direct": boolean | null,"parking": number | null,"photo_permission": string,"place_text": string | null,"post_price": number | null,"post_status": string | null,"postcode": string | null,"posted_on": string | null,"previous_price": number | null,"price_per_sqft": number | null,"project_name": string | null,"property_id": string | null,"renovation": string | null,"rental_price": number | null,"review_note": string | null,"search_text": string | null,"source_channel": string | null,"source_key": string | null,"source_url": string | null,"state": string | null,"storeys": number | null,"street": string | null,"subtype": string | null,"tenure": string | null,"title": string,"title_type": string | null,"transaction_type": string,"updated_at": string,"user_id": string,"verified_at": string | null,"video_url": string | null,"ad_ready": boolean | null
                  }
                  ComputedFields: "ad_ready"
                  Insert: {
                    "ad_key"?: string | null,"ad_permission"?: string,"advertised_market_value"?: number | null,"agency_name"?: string | null,"agent_key"?: never,"agent_name"?: string | null,"agent_phone"?: string | null,"agent_ren"?: string | null,"archived"?: boolean,"area"?: string | null,"asked_at"?: string | null,"asking_price"?: number | null,"availability"?: string,"bathrooms"?: number | null,"bedrooms"?: number | null,"built_up_sqft"?: number | null,"bumi_status"?: string | null,"category"?: string | null,"city"?: string | null,"coa_status"?: string,"code"?: string,"commission"?: string | null,"condition"?: string | null,"created_at"?: string,"demo"?: boolean,"description"?: string | null,"district"?: string | null,"estimated_market_value"?: number | null,"facing"?: string | null,"facts_at"?: string,"floor_level"?: string | null,"full_address"?: string | null,"furnishing"?: string | null,"id"?: string,"import_id"?: string | null,"is_favourite"?: boolean,"kind"?: never,"land_dimensions"?: string | null,"land_sqft"?: number | null,"lease_expiry"?: number | null,"listed_on"?: string,"lot_position"?: string | null,"maintenance_fee"?: number | null,"maps_url"?: string | null,"match_keys"?: (string)[],"negotiable"?: boolean | null,"offer"?: string | null,"original_price"?: number | null,"owner_direct"?: boolean | null,"parking"?: number | null,"photo_permission"?: string,"place_text"?: never,"post_price"?: number | null,"post_status"?: string | null,"postcode"?: string | null,"posted_on"?: string | null,"previous_price"?: number | null,"price_per_sqft"?: never,"project_name"?: string | null,"property_id"?: string | null,"renovation"?: string | null,"rental_price"?: number | null,"review_note"?: string | null,"search_text"?: never,"source_channel"?: string | null,"source_key"?: string | null,"source_url"?: string | null,"state"?: string | null,"storeys"?: number | null,"street"?: string | null,"subtype"?: string | null,"tenure"?: string | null,"title": string,"title_type"?: string | null,"transaction_type": string,"updated_at"?: string,"user_id"?: string,"verified_at"?: string | null,"video_url"?: string | null
                  }
                  Update: {
                    "ad_key"?: string | null,"ad_permission"?: string,"advertised_market_value"?: number | null,"agency_name"?: string | null,"agent_key"?: never,"agent_name"?: string | null,"agent_phone"?: string | null,"agent_ren"?: string | null,"archived"?: boolean,"area"?: string | null,"asked_at"?: string | null,"asking_price"?: number | null,"availability"?: string,"bathrooms"?: number | null,"bedrooms"?: number | null,"built_up_sqft"?: number | null,"bumi_status"?: string | null,"category"?: string | null,"city"?: string | null,"coa_status"?: string,"code"?: string,"commission"?: string | null,"condition"?: string | null,"created_at"?: string,"demo"?: boolean,"description"?: string | null,"district"?: string | null,"estimated_market_value"?: number | null,"facing"?: string | null,"facts_at"?: string,"floor_level"?: string | null,"full_address"?: string | null,"furnishing"?: string | null,"id"?: string,"import_id"?: string | null,"is_favourite"?: boolean,"kind"?: never,"land_dimensions"?: string | null,"land_sqft"?: number | null,"lease_expiry"?: number | null,"listed_on"?: string,"lot_position"?: string | null,"maintenance_fee"?: number | null,"maps_url"?: string | null,"match_keys"?: (string)[],"negotiable"?: boolean | null,"offer"?: string | null,"original_price"?: number | null,"owner_direct"?: boolean | null,"parking"?: number | null,"photo_permission"?: string,"place_text"?: never,"post_price"?: number | null,"post_status"?: string | null,"postcode"?: string | null,"posted_on"?: string | null,"previous_price"?: number | null,"price_per_sqft"?: never,"project_name"?: string | null,"property_id"?: string | null,"renovation"?: string | null,"rental_price"?: number | null,"review_note"?: string | null,"search_text"?: never,"source_channel"?: string | null,"source_key"?: string | null,"source_url"?: string | null,"state"?: string | null,"storeys"?: number | null,"street"?: string | null,"subtype"?: string | null,"tenure"?: string | null,"title"?: string,"title_type"?: string | null,"transaction_type"?: string,"updated_at"?: string,"user_id"?: string,"verified_at"?: string | null,"video_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "master_listings_import_id_user_id_fkey"
      columns: ["import_id","user_id"]
isOneToOne: false
      referencedRelation: "import_jobs"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_listings_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_listings_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_listings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"master_notes": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"listing_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"listing_id": string,"user_id"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"listing_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "master_notes_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "master_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_notes_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "radar_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_notes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"master_pairs": {
                  Row: {
                    "created_at": string,"listing_id": string,"other_id": string,"reasons": (string)[],"score": number,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"listing_id": string,"other_id": string,"reasons"?: (string)[],"score"?: number,"status"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"listing_id"?: string,"other_id"?: string,"reasons"?: (string)[],"score"?: number,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "master_pairs_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "master_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_pairs_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "radar_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_pairs_other_id_user_id_fkey"
      columns: ["other_id","user_id"]
isOneToOne: false
      referencedRelation: "master_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_pairs_other_id_user_id_fkey"
      columns: ["other_id","user_id"]
isOneToOne: false
      referencedRelation: "radar_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_pairs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"master_photos": {
                  Row: {
                    "created_at": string,"id": string,"listing_id": string,"storage_path": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"listing_id": string,"storage_path": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"listing_id"?: string,"storage_path"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "master_photos_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "master_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_photos_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "radar_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_photos_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"master_price_history": {
                  Row: {
                    "created_at": string,"id": string,"listing_id": string,"price": number,"price_type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"listing_id": string,"price": number,"price_type": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"listing_id"?: string,"price"?: number,"price_type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "master_price_history_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "master_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_price_history_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "radar_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_price_history_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"properties": {
                  Row: {
                    "area": string,"asking_price": number | null,"bathrooms": number | null,"bedrooms": number | null,"building_name": string | null,"built_up_sqft": number | null,"category": string,"city": string | null,"code": string,"condition": string | null,"created_at": string,"date_added": string,"demo": boolean,"description": string | null,"expected_price": number | null,"expiry_date": string | null,"floor_level": string | null,"full_address": string | null,"furnishing": string | null,"id": string,"is_favourite": boolean,"land_sqft": number | null,"list_price": number | null,"listing_source": string | null,"listing_status": string,"maintenance_fee": number | null,"maps_url": string | null,"market_segment": string,"market_value": number | null,"marketing_notes": string | null,"monthly_installment": number | null,"owner_email": string | null,"owner_name": string | null,"owner_phone": string | null,"ownership_verification": string,"parking": number | null,"postcode": string | null,"project_name": string | null,"property_status": string,"property_type": string,"rental_price": number | null,"search_text": string | null,"state": string,"street": string | null,"tenure": string | null,"title": string,"title_type": string | null,"transaction_type": string,"updated_at": string,"user_id": string,"video_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "area": string,"asking_price"?: number | null,"bathrooms"?: number | null,"bedrooms"?: number | null,"building_name"?: string | null,"built_up_sqft"?: number | null,"category": string,"city"?: string | null,"code"?: string,"condition"?: string | null,"created_at"?: string,"date_added"?: string,"demo"?: boolean,"description"?: string | null,"expected_price"?: number | null,"expiry_date"?: string | null,"floor_level"?: string | null,"full_address"?: string | null,"furnishing"?: string | null,"id"?: string,"is_favourite"?: boolean,"land_sqft"?: number | null,"list_price"?: never,"listing_source"?: string | null,"listing_status"?: string,"maintenance_fee"?: number | null,"maps_url"?: string | null,"market_segment"?: string,"market_value"?: number | null,"marketing_notes"?: string | null,"monthly_installment"?: number | null,"owner_email"?: string | null,"owner_name"?: string | null,"owner_phone"?: string | null,"ownership_verification"?: string,"parking"?: number | null,"postcode"?: string | null,"project_name"?: string | null,"property_status"?: string,"property_type"?: string,"rental_price"?: number | null,"search_text"?: never,"state": string,"street"?: string | null,"tenure"?: string | null,"title": string,"title_type"?: string | null,"transaction_type": string,"updated_at"?: string,"user_id"?: string,"video_url"?: string | null
                  }
                  Update: {
                    "area"?: string,"asking_price"?: number | null,"bathrooms"?: number | null,"bedrooms"?: number | null,"building_name"?: string | null,"built_up_sqft"?: number | null,"category"?: string,"city"?: string | null,"code"?: string,"condition"?: string | null,"created_at"?: string,"date_added"?: string,"demo"?: boolean,"description"?: string | null,"expected_price"?: number | null,"expiry_date"?: string | null,"floor_level"?: string | null,"full_address"?: string | null,"furnishing"?: string | null,"id"?: string,"is_favourite"?: boolean,"land_sqft"?: number | null,"list_price"?: never,"listing_source"?: string | null,"listing_status"?: string,"maintenance_fee"?: number | null,"maps_url"?: string | null,"market_segment"?: string,"market_value"?: number | null,"marketing_notes"?: string | null,"monthly_installment"?: number | null,"owner_email"?: string | null,"owner_name"?: string | null,"owner_phone"?: string | null,"ownership_verification"?: string,"parking"?: number | null,"postcode"?: string | null,"project_name"?: string | null,"property_status"?: string,"property_type"?: string,"rental_price"?: number | null,"search_text"?: never,"state"?: string,"street"?: string | null,"tenure"?: string | null,"title"?: string,"title_type"?: string | null,"transaction_type"?: string,"updated_at"?: string,"user_id"?: string,"video_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "properties_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"property_images": {
                  Row: {
                    "created_at": string,"id": string,"is_main": boolean,"property_id": string,"sort_order": number,"storage_path": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_main"?: boolean,"property_id": string,"sort_order"?: number,"storage_path": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_main"?: boolean,"property_id"?: string,"sort_order"?: number,"storage_path"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "property_images_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "property_images_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "property_images_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"property_lead_relationships": {
                  Row: {
                    "created_at": string,"id": string,"lead_id": string,"property_id": string,"relationship_type": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"lead_id": string,"property_id": string,"relationship_type"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"lead_id"?: string,"property_id"?: string,"relationship_type"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "property_lead_relationships_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "property_lead_relationships_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "property_lead_relationships_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "property_lead_relationships_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "property_lead_relationships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_searches": {
                  Row: {
                    "created_at": string,"id": string,"name": string | null,"query": string,"used_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name"?: string | null,"query": string,"used_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string | null,"query"?: string,"used_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_searches_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"search_aliases": {
                  Row: {
                    "alias": string,"created_at": string,"id": string,"meaning": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alias": string,"created_at"?: string,"id"?: string,"meaning": string,"user_id"?: string
                  }
                  Update: {
                    "alias"?: string,"created_at"?: string,"id"?: string,"meaning"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "search_aliases_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"submission_links": {
                  Row: {
                    "active": boolean,"created_at": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"token": string,"user_id"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "submission_links_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"submissions": {
                  Row: {
                    "ads_ok": boolean,"agency_name": string | null,"agent_name": string,"agent_phone": string,"agent_ren": string | null,"coa_ok": boolean,"created_at": string,"id": string,"import_id": string | null,"message": string,"photos_ok": boolean,"source_url": string | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ads_ok"?: boolean,"agency_name"?: string | null,"agent_name": string,"agent_phone": string,"agent_ren"?: string | null,"coa_ok"?: boolean,"created_at"?: string,"id"?: string,"import_id"?: string | null,"message": string,"photos_ok"?: boolean,"source_url"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Update: {
                    "ads_ok"?: boolean,"agency_name"?: string | null,"agent_name"?: string,"agent_phone"?: string,"agent_ren"?: string | null,"coa_ok"?: boolean,"created_at"?: string,"id"?: string,"import_id"?: string | null,"message"?: string,"photos_ok"?: boolean,"source_url"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "submissions_import_id_user_id_fkey"
      columns: ["import_id","user_id"]
isOneToOne: false
      referencedRelation: "import_jobs"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "submissions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"team_invites": {
                  Row: {
                    "created_at": string,"email": string,"expires_at": string,"id": string,"member_id": string | null,"token_hash": string,"used_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"member_id"?: string | null,"token_hash": string,"used_at"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"member_id"?: string | null,"token_hash"?: string,"used_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_invites_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_invites_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"telegram_bots": {
                  Row: {
                    "created_at": string,"id": string,"import_id": string | null,"last_received_at": string | null,"link_code": string | null,"owner_chat_id": number | null,"secret_hash": string,"user_id": string,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"import_id"?: string | null,"last_received_at"?: string | null,"link_code"?: string | null,"owner_chat_id"?: number | null,"secret_hash": string,"user_id"?: string,"username": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"import_id"?: string | null,"last_received_at"?: string | null,"link_code"?: string | null,"owner_chat_id"?: number | null,"secret_hash"?: string,"user_id"?: string,"username"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "telegram_bots_import_id_user_id_fkey"
      columns: ["import_id","user_id"]
isOneToOne: false
      referencedRelation: "import_jobs"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "telegram_bots_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"telegram_channels": {
                  Row: {
                    "allowed_by": string | null,"allowed_on": string | null,"chat_id": number,"created_at": string,"id": string,"import_id": string | null,"last_post_at": string | null,"own": boolean,"read_at": string | null,"read_from": number | null,"read_to": number,"status": string,"title": string,"user_id": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allowed_by"?: string | null,"allowed_on"?: string | null,"chat_id": number,"created_at"?: string,"id"?: string,"import_id"?: string | null,"last_post_at"?: string | null,"own"?: boolean,"read_at"?: string | null,"read_from"?: number | null,"read_to"?: number,"status"?: string,"title": string,"user_id"?: string,"username"?: string | null
                  }
                  Update: {
                    "allowed_by"?: string | null,"allowed_on"?: string | null,"chat_id"?: number,"created_at"?: string,"id"?: string,"import_id"?: string | null,"last_post_at"?: string | null,"own"?: boolean,"read_at"?: string | null,"read_from"?: number | null,"read_to"?: number,"status"?: string,"title"?: string,"user_id"?: string,"username"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "telegram_channels_import_id_user_id_fkey"
      columns: ["import_id","user_id"]
isOneToOne: false
      referencedRelation: "import_jobs"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "telegram_channels_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"users": {
                  Row: {
                    "agency_name": string | null,"created_at": string,"demo_mode": boolean,"email": string | null,"flip_costs": Json | null,"full_name": string,"grade_rules": Json | null,"id": string,"is_owner": boolean,"loan_interest_rate": number,"loan_margin": number,"loan_tenure_years": number,"phone": string | null,"ren_number": string | null,"updated_at": string,"wa_buyer": string | null,"wa_listing": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_name"?: string | null,"created_at"?: string,"demo_mode"?: boolean,"email"?: string | null,"flip_costs"?: Json | null,"full_name"?: string,"grade_rules"?: Json | null,"id": string,"is_owner"?: boolean,"loan_interest_rate"?: number,"loan_margin"?: number,"loan_tenure_years"?: number,"phone"?: string | null,"ren_number"?: string | null,"updated_at"?: string,"wa_buyer"?: string | null,"wa_listing"?: string | null
                  }
                  Update: {
                    "agency_name"?: string | null,"created_at"?: string,"demo_mode"?: boolean,"email"?: string | null,"flip_costs"?: Json | null,"full_name"?: string,"grade_rules"?: Json | null,"id"?: string,"is_owner"?: boolean,"loan_interest_rate"?: number,"loan_margin"?: number,"loan_tenure_years"?: number,"phone"?: string | null,"ren_number"?: string | null,"updated_at"?: string,"wa_buyer"?: string | null,"wa_listing"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"valuations": {
                  Row: {
                    "basis": string | null,"confidence": string | null,"created_at": string,"discount": number | null,"high": number | null,"latest": string | null,"listing_id": string,"low": number | null,"n": number,"reason": string | null,"scope": string | null,"source": string,"spread": number | null,"user_id": string,"value": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "basis"?: string | null,"confidence"?: string | null,"created_at"?: string,"discount"?: number | null,"high"?: number | null,"latest"?: string | null,"listing_id": string,"low"?: number | null,"n"?: number,"reason"?: string | null,"scope"?: string | null,"source": string,"spread"?: number | null,"user_id"?: string,"value"?: number | null
                  }
                  Update: {
                    "basis"?: string | null,"confidence"?: string | null,"created_at"?: string,"discount"?: number | null,"high"?: number | null,"latest"?: string | null,"listing_id"?: string,"low"?: number | null,"n"?: number,"reason"?: string | null,"scope"?: string | null,"source"?: string,"spread"?: number | null,"user_id"?: string,"value"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "valuations_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "master_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "valuations_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "radar_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "valuations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"wanted_posts": {
                  Row: {
                    "agent_key": string | null,"agent_phone": string | null,"created_at": string,"criteria": NonNullable<Json>,"demo": boolean,"id": string,"import_id": string | null,"matchable": boolean,"matched_at": string | null,"message": string,"posted_on": string | null,"source_channel": string | null,"source_key": string,"source_url": string | null,"txn": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_key"?: never,"agent_phone"?: string | null,"created_at"?: string,"criteria": NonNullable<Json>,"demo"?: boolean,"id"?: string,"import_id"?: string | null,"matchable"?: never,"matched_at"?: string | null,"message": string,"posted_on"?: string | null,"source_channel"?: string | null,"source_key": string,"source_url"?: string | null,"txn"?: never,"user_id"?: string
                  }
                  Update: {
                    "agent_key"?: never,"agent_phone"?: string | null,"created_at"?: string,"criteria"?: NonNullable<Json>,"demo"?: boolean,"id"?: string,"import_id"?: string | null,"matchable"?: never,"matched_at"?: string | null,"message"?: string,"posted_on"?: string | null,"source_channel"?: string | null,"source_key"?: string,"source_url"?: string | null,"txn"?: never,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wanted_posts_import_id_user_id_fkey"
      columns: ["import_id","user_id"]
isOneToOne: false
      referencedRelation: "import_jobs"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "wanted_posts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "advertising_view": {
                  Row: {
                    "ad_price": number | null,"area": string | null,"asking_price": number | null,"attention": (string)[] | null,"availability": string,"code": string,"created_at": string,"effective_status": string | null,"expires_on": string | null,"id": string,"listing_id": string,"platform": string,"property_id": string | null,"published_on": string | null,"rental_price": number | null,"state": string | null,"status": string,"title": string,"transaction_type": string,"updated_at": string,"url": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "advertising_records_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "master_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "advertising_records_listing_id_user_id_fkey"
      columns: ["listing_id","user_id"]
isOneToOne: false
      referencedRelation: "radar_listings"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "advertising_records_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"deals_open": {
                  Row: {
                    "co_agency": boolean | null,"created_at": string,"grp": string,"id": string,"lead_id": string | null,"listing_id": string,"score": number,"status": string,"wanted_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"follow_up_tasks_view": {
                  Row: {
                    "code": string,"completed_at": string | null,"created_at": string,"description": string | null,"due_at": string,"due_date": string | null,"effective_status": string | null,"id": string,"lead_code": string | null,"lead_id": string | null,"lead_name": string | null,"lead_phone": string | null,"lead_whatsapp": string | null,"priority": string,"property_code": string | null,"property_id": string | null,"property_title": string | null,"status": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "follow_up_tasks_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "follow_up_tasks_lead_id_user_id_fkey"
      columns: ["lead_id","user_id"]
isOneToOne: false
      referencedRelation: "leads_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "follow_up_tasks_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "follow_up_tasks_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "follow_up_tasks_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"leads_view": {
                  Row: {
                    "budget_max": number | null,"budget_min": number | null,"category": string,"classification": string,"code": string,"converted_at": string | null,"created_at": string,"email": string | null,"financing_status": string | null,"full_name": string,"furnishing_preference": string | null,"id": string,"last_contact_at": string | null,"loan_eligibility": number | null,"move_in_date": string | null,"needs_follow_up": boolean | null,"next_follow_up_at": string | null,"owner_appointment_at": string | null,"owner_asking_price": number | null,"owner_expected_price": number | null,"owner_outstanding_loan": number | null,"owner_property_address": string | null,"owner_property_type": string | null,"owner_reason": string | null,"owner_urgency": string | null,"owner_valuation_notes": string | null,"phone": string,"phone_normalized": string | null,"preferred_bathrooms": number | null,"preferred_bedrooms": number | null,"preferred_contact": string,"preferred_location": string | null,"preferred_property_type": string | null,"purchase_timeline": string | null,"remarks": string | null,"rental_duration_months": number | null,"search_text": string | null,"source": string,"status": string,"updated_at": string,"user_id": string,"whatsapp": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "leads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"properties_view": {
                  Row: {
                    "area": string,"asking_price": number | null,"bathrooms": number | null,"bedrooms": number | null,"building_name": string | null,"built_up_sqft": number | null,"category": string,"city": string | null,"code": string,"condition": string | null,"created_at": string,"date_added": string,"description": string | null,"effective_listing_status": string | null,"effective_status": string | null,"expected_price": number | null,"expiry_date": string | null,"floor_level": string | null,"full_address": string | null,"furnishing": string | null,"id": string,"is_favourite": boolean,"land_sqft": number | null,"list_price": number | null,"listing_source": string | null,"listing_status": string,"main_image_path": string | null,"maintenance_fee": number | null,"maps_url": string | null,"market_segment": string,"market_value": number | null,"marketing_notes": string | null,"monthly_installment": number | null,"owner_email": string | null,"owner_name": string | null,"owner_phone": string | null,"ownership_verification": string,"parking": number | null,"postcode": string | null,"project_name": string | null,"property_status": string,"property_type": string,"rental_price": number | null,"search_text": string | null,"state": string,"street": string | null,"tenure": string | null,"title": string,"title_type": string | null,"transaction_type": string,"updated_at": string,"user_id": string,"video_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "area"?: string | null,"asking_price"?: number | null,"bathrooms"?: number | null,"bedrooms"?: number | null,"building_name"?: string | null,"built_up_sqft"?: number | null,"category"?: string | null,"city"?: string | null,"code"?: string | null,"condition"?: string | null,"created_at"?: string | null,"date_added"?: string | null,"description"?: string | null,"effective_listing_status"?: never,"effective_status"?: never,"expected_price"?: number | null,"expiry_date"?: string | null,"floor_level"?: string | null,"full_address"?: string | null,"furnishing"?: string | null,"id"?: string | null,"is_favourite"?: boolean | null,"land_sqft"?: number | null,"list_price"?: number | null,"listing_source"?: string | null,"listing_status"?: string | null,"main_image_path"?: never,"maintenance_fee"?: number | null,"maps_url"?: string | null,"market_segment"?: string | null,"market_value"?: number | null,"marketing_notes"?: string | null,"monthly_installment"?: number | null,"owner_email"?: string | null,"owner_name"?: string | null,"owner_phone"?: string | null,"ownership_verification"?: string | null,"parking"?: number | null,"postcode"?: string | null,"project_name"?: string | null,"property_status"?: string | null,"property_type"?: string | null,"rental_price"?: number | null,"search_text"?: string | null,"state"?: string | null,"street"?: string | null,"tenure"?: string | null,"title"?: string | null,"title_type"?: string | null,"transaction_type"?: string | null,"updated_at"?: string | null,"user_id"?: string | null,"video_url"?: string | null
                         }
                        Update: {
                           "area"?: string | null,"asking_price"?: number | null,"bathrooms"?: number | null,"bedrooms"?: number | null,"building_name"?: string | null,"built_up_sqft"?: number | null,"category"?: string | null,"city"?: string | null,"code"?: string | null,"condition"?: string | null,"created_at"?: string | null,"date_added"?: string | null,"description"?: string | null,"effective_listing_status"?: never,"effective_status"?: never,"expected_price"?: number | null,"expiry_date"?: string | null,"floor_level"?: string | null,"full_address"?: string | null,"furnishing"?: string | null,"id"?: string | null,"is_favourite"?: boolean | null,"land_sqft"?: number | null,"list_price"?: number | null,"listing_source"?: string | null,"listing_status"?: string | null,"main_image_path"?: never,"maintenance_fee"?: number | null,"maps_url"?: string | null,"market_segment"?: string | null,"market_value"?: number | null,"marketing_notes"?: string | null,"monthly_installment"?: number | null,"owner_email"?: string | null,"owner_name"?: string | null,"owner_phone"?: string | null,"ownership_verification"?: string | null,"parking"?: number | null,"postcode"?: string | null,"project_name"?: string | null,"property_status"?: string | null,"property_type"?: string | null,"rental_price"?: number | null,"search_text"?: string | null,"state"?: string | null,"street"?: string | null,"tenure"?: string | null,"title"?: string | null,"title_type"?: string | null,"transaction_type"?: string | null,"updated_at"?: string | null,"user_id"?: string | null,"video_url"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "properties_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"radar_listings": {
                  Row: {
                    "ad_key": string | null,"ad_permission": string,"advertised_market_value": number | null,"agency_name": string | null,"agent_key": string | null,"agent_name": string | null,"agent_phone": string | null,"agent_ren": string | null,"archived": boolean,"area": string | null,"asked_at": string | null,"asking_price": number | null,"availability": string,"bathrooms": number | null,"bedrooms": number | null,"built_up_sqft": number | null,"bumi_status": string | null,"category": string | null,"city": string | null,"coa_status": string,"code": string,"commission": string | null,"condition": string | null,"created_at": string,"demo": boolean,"description": string | null,"district": string | null,"estimated_market_value": number | null,"facing": string | null,"facts_at": string,"floor_level": string | null,"full_address": string | null,"furnishing": string | null,"id": string,"import_id": string | null,"is_favourite": boolean,"kind": string,"land_dimensions": string | null,"land_sqft": number | null,"lease_expiry": number | null,"listed_on": string,"lot_position": string | null,"maintenance_fee": number | null,"maps_url": string | null,"match_keys": (string)[],"negotiable": boolean | null,"offer": string | null,"original_price": number | null,"owner_direct": boolean | null,"parking": number | null,"photo_permission": string,"place_text": string | null,"postcode": string | null,"posted_on": string | null,"previous_price": number | null,"price_per_sqft": number | null,"project_name": string | null,"property_id": string | null,"renovation": string | null,"rental_price": number | null,"review_note": string | null,"search_text": string | null,"source_channel": string | null,"source_key": string | null,"source_url": string | null,"state": string | null,"storeys": number | null,"street": string | null,"subtype": string | null,"tenure": string | null,"title": string,"title_type": string | null,"transaction_type": string,"updated_at": string,"user_id": string,"verified_at": string | null,"video_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "ad_key"?: string | null,"ad_permission"?: string | null,"advertised_market_value"?: number | null,"agency_name"?: string | null,"agent_key"?: string | null,"agent_name"?: string | null,"agent_phone"?: string | null,"agent_ren"?: string | null,"archived"?: boolean | null,"area"?: string | null,"asked_at"?: string | null,"asking_price"?: number | null,"availability"?: string | null,"bathrooms"?: number | null,"bedrooms"?: number | null,"built_up_sqft"?: number | null,"bumi_status"?: string | null,"category"?: string | null,"city"?: string | null,"coa_status"?: string | null,"code"?: string | null,"commission"?: string | null,"condition"?: string | null,"created_at"?: string | null,"demo"?: boolean | null,"description"?: string | null,"district"?: string | null,"estimated_market_value"?: number | null,"facing"?: string | null,"facts_at"?: string | null,"floor_level"?: string | null,"full_address"?: string | null,"furnishing"?: string | null,"id"?: string | null,"import_id"?: string | null,"is_favourite"?: boolean | null,"kind"?: string | null,"land_dimensions"?: string | null,"land_sqft"?: number | null,"lease_expiry"?: number | null,"listed_on"?: string | null,"lot_position"?: string | null,"maintenance_fee"?: number | null,"maps_url"?: string | null,"match_keys"?: (string)[] | null,"negotiable"?: boolean | null,"offer"?: string | null,"original_price"?: number | null,"owner_direct"?: boolean | null,"parking"?: number | null,"photo_permission"?: string | null,"place_text"?: string | null,"postcode"?: string | null,"posted_on"?: string | null,"previous_price"?: number | null,"price_per_sqft"?: number | null,"project_name"?: string | null,"property_id"?: string | null,"renovation"?: string | null,"rental_price"?: number | null,"review_note"?: string | null,"search_text"?: string | null,"source_channel"?: string | null,"source_key"?: string | null,"source_url"?: string | null,"state"?: string | null,"storeys"?: number | null,"street"?: string | null,"subtype"?: string | null,"tenure"?: string | null,"title"?: string | null,"title_type"?: string | null,"transaction_type"?: string | null,"updated_at"?: string | null,"user_id"?: string | null,"verified_at"?: string | null,"video_url"?: string | null
                         }
                        Update: {
                           "ad_key"?: string | null,"ad_permission"?: string | null,"advertised_market_value"?: number | null,"agency_name"?: string | null,"agent_key"?: string | null,"agent_name"?: string | null,"agent_phone"?: string | null,"agent_ren"?: string | null,"archived"?: boolean | null,"area"?: string | null,"asked_at"?: string | null,"asking_price"?: number | null,"availability"?: string | null,"bathrooms"?: number | null,"bedrooms"?: number | null,"built_up_sqft"?: number | null,"bumi_status"?: string | null,"category"?: string | null,"city"?: string | null,"coa_status"?: string | null,"code"?: string | null,"commission"?: string | null,"condition"?: string | null,"created_at"?: string | null,"demo"?: boolean | null,"description"?: string | null,"district"?: string | null,"estimated_market_value"?: number | null,"facing"?: string | null,"facts_at"?: string | null,"floor_level"?: string | null,"full_address"?: string | null,"furnishing"?: string | null,"id"?: string | null,"import_id"?: string | null,"is_favourite"?: boolean | null,"kind"?: string | null,"land_dimensions"?: string | null,"land_sqft"?: number | null,"lease_expiry"?: number | null,"listed_on"?: string | null,"lot_position"?: string | null,"maintenance_fee"?: number | null,"maps_url"?: string | null,"match_keys"?: (string)[] | null,"negotiable"?: boolean | null,"offer"?: string | null,"original_price"?: number | null,"owner_direct"?: boolean | null,"parking"?: number | null,"photo_permission"?: string | null,"place_text"?: string | null,"postcode"?: string | null,"posted_on"?: string | null,"previous_price"?: number | null,"price_per_sqft"?: number | null,"project_name"?: string | null,"property_id"?: string | null,"renovation"?: string | null,"rental_price"?: number | null,"review_note"?: string | null,"search_text"?: string | null,"source_channel"?: string | null,"source_key"?: string | null,"source_url"?: string | null,"state"?: string | null,"storeys"?: number | null,"street"?: string | null,"subtype"?: string | null,"tenure"?: string | null,"title"?: string | null,"title_type"?: string | null,"transaction_type"?: string | null,"updated_at"?: string | null,"user_id"?: string | null,"verified_at"?: string | null,"video_url"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "master_listings_import_id_user_id_fkey"
      columns: ["import_id","user_id"]
isOneToOne: false
      referencedRelation: "import_jobs"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_listings_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_listings_property_id_user_id_fkey"
      columns: ["property_id","user_id"]
isOneToOne: false
      referencedRelation: "properties_view"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "master_listings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "accept_invite":
{ Args: { "p_name": string,"p_password": string,"p_token": string }; Returns: string
                           },
"ad_key":
{ Args: { "p_phone": string,"p_text": string }; Returns: string
                           },
"ad_lead":
{ Args: { "p_about": string,"p_name": string,"p_phone": string,"p_token": string }; Returns: undefined
                           },
"ad_page":
{ Args: { "p_token": string }; Returns: Json
                           },
"ad_ready":
{ Args: { "m": Omit<Database["public"]['Tables']["master_listings"]['Row'], Database["public"]['Tables']["master_listings"]['ComputedFields']> }; Returns: boolean
                           },
"agent_list":
{ Args: { "p_due": boolean,"p_limit": number,"p_offset": number,"p_query": string }; Returns: Json
                           },
"assistant_add":
{ Args: { "p_name": string,"p_note": string,"p_phone": string,"p_stage": string }; Returns: string
                           },
"assistant_alert_info":
{ Args: { "p_chat": string,"p_secret": string }; Returns: Json
                           },
"assistant_begin_send":
{ Args: { "p_body": string,"p_message": string }; Returns: Json
                           },
"assistant_call_in":
{ Args: { "p_chat": string,"p_reasons": (string)[] }; Returns: undefined
                           },
"assistant_claim":
{ Args: { "p_chat": string,"p_message": string,"p_secret": string,"p_version": string }; Returns: Json
                           },
"assistant_enter":
{ Args: { "p_secret": string }; Returns: {
              "created_at": string,
"last_received_at": string | null,
"mode": string,
"prompt_version": string,
"secret_hash": string,
"services": string,
"suite_passed": (number)[],
"suite_version": string | null,
"tested_at": string | null,
"tested_version": string | null,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "assistant_settings"
        isOneToOne: true
        isSetofReturn: false
      } },
"assistant_forget":
{ Args: { "p_chat": string }; Returns: undefined
                           },
"assistant_mark":
{ Args: { "p_message": string,"p_secret": string,"p_state": string,"p_wa_id": string }; Returns: undefined
                           },
"assistant_receive":
{ Args: { "p_event": Json,"p_secret": string }; Returns: Json
                           },
"assistant_save_turn":
{ Args: { "p_chat": string,"p_message": string,"p_secret": string,"p_turn": Json }; Returns: Json
                           },
"assistant_trouble":
{ Args: { "p_chat": string,"p_reason": string,"p_secret": string }; Returns: undefined
                           },
"assistant_write":
{ Args: { "p_body": string,"p_chat": string }; Returns: Json
                           },
"bmv_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"board":
{ Args: { "p_token": string }; Returns: Json
                           },
"buyer_alerts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"buyer_test":
{ Args: { "k": string,"rent": boolean,"v": Json }; Returns: string
                           },
"checked_official":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"clear_demo":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"comparables":
{ Args: { "p_listing": string,"p_source": string }; Returns: {
              "adjusted": number,"area": string,"basis": string,"built_up_sqft": number,"category": string,"dated": string,"floor_level": string,"id": string,"land_sqft": number,"price": number,"road": string,"scheme": string,"scope": string,"source_name": string,"source_url": string,"tenure": string
            }[]
                           },
"comparables_of":
{ Args: { "l": Omit<Database["public"]['Tables']["master_listings"]['Row'], Database["public"]['Tables']["master_listings"]['ComputedFields']>,"p_source": string }; Returns: {
              "adjusted": number,"area": string,"basis": string,"built_up_sqft": number,"category": string,"dated": string,"floor_level": string,"id": string,"land_sqft": number,"price": number,"road": string,"scheme": string,"scope": string,"source_name": string,"source_url": string,"tenure": string
            }[]
                           },
"comparables_within":
{ Args: { "l": Omit<Database["public"]['Tables']["master_listings"]['Row'], Database["public"]['Tables']["master_listings"]['ComputedFields']>,"p_area_most": number,"p_area_tol": number,"p_days": number,"p_most": number,"p_source": string,"p_tol": number }; Returns: {
              "adjusted": number,"area": string,"basis": string,"built_up_sqft": number,"category": string,"dated": string,"floor_level": string,"id": string,"land_sqft": number,"price": number,"project": string,"road": string,"scheme": string,"scope": string,"source_name": string,"source_url": string,"tenure": string
            }[]
                           },
"correct_terms":
{ Args: { "terms": Json,"uid": string }; Returns: Json
                           },
"dashboard_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"deal_alert_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"deal_market":
{ Args: { "p_ads_days": number,"p_rows": Json,"p_tol": number }; Returns: Json
                           },
"deal_page":
{ Args: { "p_limit": number,"p_offset": number,"p_tab": string }; Returns: Json
                           },
"deal_queue":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"decide_match":
{ Args: { "p_listing": string,"p_others": (string)[],"p_same": boolean }; Returns: undefined
                           },
"demo_on":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"duplicate_queue":
{ Args: { "p_limit": number,"p_offset": number }; Returns: Json
                           },
"estimate_ads":
{ Args: { "p_rows": Json }; Returns: Json
                           },
"estimate_of":
{ Args: { "l": Omit<Database["public"]['Tables']["master_listings"]['Row'], Database["public"]['Tables']["master_listings"]['ComputedFields']>,"p_source": string }; Returns: {
              "basis": string,"confidence": string,"discount": number,"high": number,"latest": string,"low": number,"n": number,"reason": string,"scope": string,"spread": number,"value": number
            }[]
                           },
"find_duplicate_properties":
{ Args: { "p_address"?: string,"p_area": string,"p_built_up"?: number,"p_category": string,"p_exclude"?: string,"p_floor"?: string,"p_owner_phone"?: string,"p_project"?: string,"p_title": string }; Returns: {
              "area": string,"code": string,"effective_status": string,"id": string,"reason": string,"title": string
            }[]
                           },
"finish_official":
{ Args: { "p_job": string,"p_version": number }; Returns: number
                           },
"import_market":
{ Args: { "p_failed": number,"p_job": string,"p_rows": Json }; Returns: number
                           },
"import_master":
{ Args: { "p_failed": number,"p_job": string,"p_rows": Json }; Returns: Json
                           },
"import_official":
{ Args: { "p_job": string,"p_rows": Json }; Returns: number
                           },
"import_telegram":
{ Args: { "p_failed": number,"p_job": string,"p_rows": Json,"p_wanted": Json }; Returns: Json
                           },
"invite_info":
{ Args: { "p_token": string }; Returns: Json
                           },
"is_owner":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_registration_open":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"kl_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"make_code":
{ Args: { "n": number,"prefix": string }; Returns: string
                           },
"market_group":
{ Args: { "p_category": string,"p_storeys": number }; Returns: string
                           },
"master_filter_options":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"master_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"master_term":
{ Args: { "alts": Json,"col": string }; Returns: string
                           },
"match_buyer":
{ Args: { "p": Json,"p_limit"?: number,"p_since"?: string }; Returns: Json
                           },
"normalize_phone":
{ Args: { "p": string }; Returns: string
                           },
"normalize_text":
{ Args: { "p": string }; Returns: string
                           },
"note_deal":
{ Args: { "p_deal": string,"p_kind": string,"p_price": number }; Returns: undefined
                           },
"own_prefix":
{ Args: { "p_username": string }; Returns: string
                           },
"place_key":
{ Args: { "p": string }; Returns: string
                           },
"place_names":
{ Args: { "p": string }; Returns: (string)[]
                           },
"place_near":
{ Args: { "a": string,"b": string }; Returns: boolean
                           },
"post_no":
{ Args: { "p_key": string }; Returns: number
                           },
"property_filter_options":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"radar_page":
{ Args: { "p_discount": number,"p_group": string,"p_most"?: number,"p_price": number,"p_states": (string)[],"p_tab": string }; Returns: Json
                           },
"remember_search":
{ Args: { "p_query": string }; Returns: undefined
                           },
"report_data":
{ Args: { "p_from"?: string,"p_to"?: string }; Returns: Json
                           },
"save_deals":
{ Args: { "p_at": string,"p_deals": Json,"p_items": Json }; Returns: undefined
                           } |
{ Args: { "p_drop": number,"p_max": number,"p_rows": Json }; Returns: Json
                           },
"search_master":
{ Args: { "p": Json }; Returns: Json
                           },
"set_main_image":
{ Args: { "p_image": string }; Returns: undefined
                           },
"source_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"submission_open":
{ Args: { "p_token": string }; Returns: string
                           },
"submission_photo_ok":
{ Args: { "p_name": string }; Returns: boolean
                           },
"submit_listing":
{ Args: { "p": Json,"p_token": string }; Returns: string
                           },
"sync_channel":
{ Args: { "p_channel": string,"p_from": number,"p_gone": (number)[],"p_rows": Json,"p_to": number }; Returns: Json
                           },
"task_counts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"team_invite":
{ Args: { "p_email": string,"p_hash": string,"p_member": string }; Returns: undefined
                           },
"team_members":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"full_name": string,"id": string,"joined": string,"last_sign_in": string,"paused": boolean
            }[]
                           },
"team_owner":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"team_pause":
{ Args: { "p_member": string,"p_paused": boolean }; Returns: undefined
                           },
"telegram_receive":
{ Args: { "p_bot": string,"p_event": Json,"p_secret": string }; Returns: Json
                           },
"title_names":
{ Args: { "p": string }; Returns: (string)[]
                           },
"undo_import":
{ Args: { "p_job": string }; Returns: number
                           },
"value_listings":
{ Args: Record<PropertyKey, never>; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
