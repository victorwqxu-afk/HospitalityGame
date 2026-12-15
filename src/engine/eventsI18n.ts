import type { LocalizedText } from '../data/scenarios';

export interface EventI18nEntry {
  title: string;
  story: string;
  choices: Record<
    string,
    {
      label: string;
      riskHint: string;
      outcomeText: string;
      safeText?: string;
      triggeredText?: string;
    }
  >;
}

export const GENERAL_EVENTS_EN: Record<string, EventI18nEntry> = {
  oversell_crisis: {
    title: '[Peak Overbooking Crisis]',
    story: 'OTA inventory synced late—you sold 3 extra rooms on a full house! Furious guests are banging on the front desk.',
    choices: {
      comp_five_star: {
        label: 'A. Upgrade them to the 5-star hotel next door & cover cab fare',
        riskHint: '[High cash payout · Boosts guest reputation]',
        outcomeText: 'You covered suites next door plus taxi fare—the guests praised your class online!',
      },
      hard_refund: {
        label: 'B. Cancel the bookings & issue room-rate refunds only',
        riskHint: '[Zero cash spend · Severe rating drop & OTA traffic cut tomorrow]',
        outcomeText: 'Angry travelers livestreamed from your lobby and the platform throttled your listing.',
      },
      secret_room_ad: {
        label: 'C. Unlock the GM’s "Secret Showcase Suite"',
        riskHint: '[Watch Ad · Zero cash spend & protects reputation]',
        outcomeText: 'The GM cleared a reserve showcase suite with complimentary fruit—crisis solved!',
      },
    },
  },
  influencer_visit: {
    title: '[Million-Follower Vlogger Check-In]',
    story: 'A self-proclaimed hotel critic hints at posting a viral review if you comp a suite upgrade.',
    choices: {
      accept_collab: {
        label: 'A. Grant the free suite upgrade for promo coverage',
        riskHint: '[Give up 1 room tonight · Chance for multi-day traffic boom or fake-bot flop]',
        outcomeText: 'You offered your sunlit corner suite and welcome card.',
        safeText: 'The reel hit 100k views overnight—your lobby became the weekend hotspot!',
        triggeredText: 'Flopped! Turn out their followers were bots, and they still left a petty nitpick.',
      },
      polite_refuse: {
        label: 'B. Politely decline & insist on standard room rate',
        riskHint: '[No comp loss · Risk of passive-aggressive negative post]',
        outcomeText: 'You kept policies consistent and charged regular rate.',
        safeText: 'They paid fairly and even complemented the mattress comfort.',
        triggeredText: 'The salty vlogger posted a snarky "avoid this stingy hotel" thread.',
      },
    },
  },
  ota_extortion: {
    title: '[Suspicious 1-Star Refund Extortion]',
    story: 'A checked-out guest sends a blurry photo of hair on a sheet, hinting a full refund stops a 1-star post.',
    choices: {
      full_refund: {
        label: 'A. Issue full refund to settle quietly',
        riskHint: '[Refund room revenue · Preserves current rating]',
        outcomeText: 'You bit the bullet and refunded the room to protect your store score.',
      },
      fight_with_cctv: {
        label: 'B. Pull housekeeping logs & appeal to the platform',
        riskHint: '[Zero cash cost · Short-term score dip, boosts team morale & cuts VC]',
        outcomeText: 'Team loved seeing management stand up for housekeeping!',
      },
      pr_removal_ad: {
        label: 'C. Call Senior PR Hotline to Contest & Clear Review',
        riskHint: '[Watch Ad · Zero cash loss & score untouched]',
        outcomeText: 'Verified timestamped room inspection photos got the extortion review removed!',
      },
    },
  },
  concert_encore: {
    title: '[Surprise Stadium Encore Announced!]',
    story: 'The stadium added a surprise show tomorrow! Nearby rates are soaring, and housekeeping demands double overtime.',
    choices: {
      pay_overtime: {
        label: 'A. Pay the overtime bonus & unlock full stadium demand',
        riskHint: '[Higher fixed cost tomorrow · Massive demand surge tomorrow]',
        outcomeText: 'Housekeeping cheered and prepped every room early for tomorrow’s concert wave!',
      },
      squeeze_staff: {
        label: 'B. Refuse overtime pay & demand they stretch hours',
        riskHint: '[Save fixed cost · Severe room closures tomorrow & reputation hit]',
        outcomeText: 'Turnover crawled; several rooms stayed unready even during the stadium rush.',
      },
    },
  },
  competitor_price_war: {
    title: '[Budget Rival Starts a Brutal Price War]',
    story: 'Across the street, a rival slashed rates with free breakfast included—walk-ins are drifting over.',
    choices: {
      follow_cut: {
        label: 'A. Match their deep discounts temporarily',
        riskHint: '[Protect occupancy · Caps max ADR ceiling for 2 days]',
        outcomeText: 'Rooms stayed busy, though daily margins shrank tightly.',
      },
      differentiate: {
        label: 'B. Hold rate & upgrade local welcome gifts instead',
        riskHint: '[Spend cash on amenities · Raises fair rate anchor & rating]',
        outcomeText: 'Quality perks set you cleanly apart from discount bargain hunters!',
      },
    },
  },
  pipe_burst: {
    title: '[3rd Floor Heating Pipe Leak]',
    story: 'Water seeped into two 3rd-floor ceilings overnight right before daytime arrivals.',
    choices: {
      emergency_plumber: {
        label: 'A. Call emergency master plumber overnight',
        riskHint: '[High repair fee · Keeps all rooms open cleanly]',
        outcomeText: 'Leak was sealed before sunrise—guests never noticed a thing.',
      },
      shut_floor: {
        label: 'B. Close the wing temporarily until standard maintenance arrives',
        riskHint: '[Small repair bill · Fewer available rooms today & slight rep dip]',
        outcomeText: 'Saved upfront repair spend while isolating the wet corridor.',
      },
      warranty_ad: {
        label: 'C. Claim Original Contractor Emergency Warranty',
        riskHint: '[Watch Ad · Free overnight fix & facility boost]',
        outcomeText: 'Builder sent an emergency crew free of charge within the hour!',
      },
    },
  },
  ota_commission_hike: {
    title: '[OTA Account Manager Pitches "Gold Traffic Pack"]',
    story: 'Your platform rep pushes a paid homepage placement boost—or hints organic visibility may cool off.',
    choices: {
      buy_traffic: {
        label: 'A. Accept higher commission briefly for top-slot traffic',
        riskHint: '[Higher OTA fee · Big multi-day OTA traffic lift]',
        outcomeText: 'Your hotel climbed into the district top-3 search carousel!',
      },
      focus_private: {
        label: 'B. Decline upsell & push direct member focus',
        riskHint: '[Preserve commission rate · Risk of temporary OTA traffic dip]',
        outcomeText: 'Saved commission points and focused on direct repeat guests.',
      },
    },
  },
  ota_99_bug: {
    title: '[Night Auditor Fat-Fingered a Flash Sale Rate!]',
    story: 'An intern accidentally listed several rooms on the platform at clearance prices for 10 minutes—6 orders slipped through.',
    choices: {
      honor_bug: {
        label: 'A. Honor the glitch bookings with grace',
        riskHint: '[Big direct cash hit · Big rating & new member boost]',
        outcomeText: 'Guests couldn’t believe their luck and flooded comments with 5-star praise!',
      },
      cancel_bug: {
        label: 'B. Cancel the glitch orders & issue standard apology vouchers',
        riskHint: '[Small cash compensation · Rating drop from disappointed bookers]',
        outcomeText: 'Minimized cash damage, though several guests left frustrated complaints.',
      },
      bug_rollback_ad: {
        label: 'C. Trigger Platform Glitch Protection Rollback',
        riskHint: '[Watch Ad · Clean rollback with zero cash or rating loss]',
        outcomeText: 'Platform risk control voided the obvious price error amicably!',
      },
    },
  },
  wedding_morning_chaos: {
    title: '[Bridal Door-Games Pack the Corridor]',
    story: 'A festive wedding party is playing noisy morning games down the 4th floor hallway.',
    choices: {
      host_tea_corner: {
        label: 'A. Guide the party to the lobby tea corner with snacks',
        riskHint: '[Small hospitality expense · Turns potential noise into delight]',
        outcomeText: 'Everyone got photos in the lounge while corridor neighbors slept peacefully!',
      },
      enforce_quiet: {
        label: 'B. Send security to enforce strict hallway quiet',
        riskHint: '[Zero cash spend · Risk of irritating either side without soundproofing]',
        outcomeText: 'Order returned after awkward complaints on both sides.',
      },
    },
  },
  street_construction: {
    title: '[Overnight Municipal Road Resurfacing]',
    story: 'City crews rolled asphalt pavers right beneath your street-facing windows.',
    choices: {
      earplugs_milk: {
        label: 'A. Deliver acoustic earplugs & warm milk to street-facing guests',
        riskHint: '[Small amenity expense · Protects rating]',
        outcomeText: 'Thoughtful turndown care softened the street noise completely.',
      },
      ignore_noise: {
        label: 'B. Assume most guests sleep through it',
        riskHint: '[Zero cash spend · Reputation hit unless soundproofed]',
        outcomeText: 'Light sleepers grumbled at checkout unless windows were double-glazed.',
      },
    },
  },
  corporate_retainer: {
    title: '[Tech Neighbor Seeks Direct Corporate Account]',
    story: 'A nearby startup asks to skip OTAs and sign an annual direct-stay corporate rate.',
    choices: {
      sign_vip_corp: {
        label: 'A. Print custom welcome kits & sign direct corporate pact',
        riskHint: '[Small onboarding expense · Adds direct members & multi-day member demand]',
        outcomeText: 'Finance directors loved zero platform friction and added your hotel to HR guides!',
      },
      pass_corp: {
        label: 'B. Keep rates flexible without special perks',
        riskHint: '[Zero cost · Small member pool trickle]',
        outcomeText: 'Employees still trickle in sporadically at retail walk-in pricing.',
      },
    },
  },
  airline_cancellation: {
    title: '[Heavy Fog Grounds Airport Departures]',
    story: 'Overnight fog cancelled evening flights—stranded business travelers are scrambling for rooms!',
    choices: {
      shuttle_grab: {
        label: 'A. Dispatch a 9-seat shuttle straight to arrivals',
        riskHint: '[Shuttle rental fee · Big demand surge today & new member]',
        outcomeText: 'Your "Warm Shuttle" sign scooped an entire van of grateful stranded flyers!',
      },
      wait_online: {
        label: 'B. Wait for online spillover bookings passively',
        riskHint: '[Zero upfront cost · Mild demand boost today]',
        outcomeText: 'You picked up a handful of late-night emergency bookings effortlessly.',
      },
    },
  },
  linen_vendor_hike: {
    title: '[Linen Vendor Hikes Wash Fees Abruptly]',
    story: 'Your laundry partner abruptly raised per-sheet washing fees due to detergent surcharges.',
    choices: {
      switch_vendor: {
        label: 'A. Prepay a quarterly lock-in with a larger backup laundry plant',
        riskHint: '[Upfront cash outlay · Cuts variable cost per room for days]',
        outcomeText: 'Your crisp new supplier turned out faster and cheaper per turnover!',
      },
      swallow_hike: {
        label: 'B. Preserve cash & absorb the temporary surcharge',
        riskHint: '[Zero upfront cost · Higher variable cost per room for days]',
        outcomeText: 'Cash stayed liquid, though margins thinned over the next few turnovers.',
      },
    },
  },
  housekeeping_burnout: {
    title: '[Housekeeping Exhausted After Back-to-Back Sellouts]',
    story: 'Senior housekeepers are wearing out after nonstop high occupancy; turnover speed is slipping.',
    choices: {
      hire_parttime: {
        label: 'A. Bring in hourly backup helpers & order milk tea',
        riskHint: '[Extra daily labor spend · Protects rating & speeds turnover]',
        outcomeText: 'The team bounced back smiling and polished every room on time!',
      },
      push_through: {
        label: 'B. Push existing staff to finish without backup',
        riskHint: '[Zero cash spend · Rooms slip slightly or risk late check-in complaints]',
        outcomeText: 'Late check-ins piled up briefly while rooms finished cleaning.',
      },
    },
  },
  mystery_inspector: {
    title: '[Design Magazine Editor Checks In Anonymously]',
    story: 'Your receptionist suspects Guest #806 is a boutique hotel columnist scouting regional gems.',
    choices: {
      citywalk_map: {
        label: 'A. Print a hand-drawn neighborhood walking map as turndown gift',
        riskHint: '[Small prep expense · High chance of editorial feature raising fair rate & rep]',
        outcomeText: 'You slipped neighborhood tea-house & bookshop notes onto their pillow.',
        safeText: 'The columnist raved about your local soul—brand prestige & fair rate climbed!',
        triggeredText: 'Issue slots were full, though the editor left a warm 5-star review.',
      },
      keep_normal: {
        label: 'B. Treat like any regular VIP check-in',
        riskHint: '[Zero cost · Modest rating bump]',
        outcomeText: 'Solid standard service earned a polite compliment at checkout.',
      },
    },
  },
  gov_consumption_voucher: {
    title: '[City Tourism Bureau Launches Staycation Vouchers]',
    story: 'District tourism officials offer co-funded staycation subsidies for participating boutiques.',
    choices: {
      join_voucher: {
        label: 'A. Print lobby posters & join the subsidy campaign',
        riskHint: '[Small marketing fee · Multi-day district traffic lift & new members]',
        outcomeText: 'Coupon travelers packed weekend searches and discovered your lobby!',
      },
      skip_voucher: {
        label: 'B. Skip paperwork & stick to normal pricing',
        riskHint: '[Zero cost · Normal mild spillovers]',
        outcomeText: 'Clean simple operations while neighboring traffic stayed steady.',
      },
    },
  },
  power_grid_maintenance: {
    title: '[Scheduled Substation Grid Check Tonight]',
    story: 'City power announces brief late-night switching for voltage maintenance.',
    choices: {
      rent_backup_gen: {
        label: 'A. Rent a silent standby power pack just in case',
        riskHint: '[Rental fee · Seamless power & protects rating]',
        outcomeText: 'Seamless switchover kept Wi-Fi, AC, and elevators humming all night.',
      },
      notify_early: {
        label: 'B. Issue early notices & LED nightlights to rooms',
        riskHint: '[Zero cash cost · Slight risk of mild comfort complaint]',
        outcomeText: 'Most guests appreciated the heads-up, barring minor grumbles.',
      },
    },
  },
  guest_lost_watch: {
    title: '[Executive Panics Over Missing Luxury Watch]',
    story: 'Hours after checkout, a VIP executive calls frantically claiming a luxury watch vanished in his suite.',
    choices: {
      all_hands_search: {
        label: 'A. Hold turnover & inspect room + linen bags methodically',
        riskHint: '[Slight temporary room hold · Big rating & loyal member gain]',
        outcomeText: 'Found it tucked under the duvet corner—guest sent a heartfelt thank-you note!',
      },
      routine_check: {
        label: 'B. Rely on basic lost-and-found log only',
        riskHint: '[All rooms open · Risk of suspicious feedback]',
        outcomeText: 'Routine log turned up nothing, leaving the guest tense.',
      },
      vip_detective_ad: {
        label: 'C. Dispatch Rapid Room-Trace & CCTV Audit',
        riskHint: '[Watch Ad · Instant trace recovers watch & wins reputation]',
        outcomeText: 'Security timestamps traced the watch cleanly inside luggage pockets!',
      },
    },
  },
  coffee_machine_jam: {
    title: '[Lobby Espresso Machine Chokes at Morning Rush]',
    story: 'Checking-out business travelers are queuing while your prized espresso boiler faults.',
    choices: {
      express_tech: {
        label: 'A. Call express technician + partner craft coffee delivery',
        riskHint: '[Service expense · Keeps quality prestige & facility steady]',
        outcomeText: 'Guests barely waited and praised the seamless cold-brew backup!',
      },
      instant_coffee: {
        label: 'B. Put out instant sachets temporarily',
        riskHint: '[Zero spend · Mild rating & facility dip]',
        outcomeText: 'Coffee snobs side-eyed the instant packets.',
      },
    },
  },
  pet_friendly_request: {
    title: '[Traveler Asks to Check In With a Corgi]',
    story: 'A stylish guest arriving in the rain offers an extra pet-cleaning fee for a two-night Corgi stay.',
    choices: {
      welcome_pet: {
        label: 'A. Welcome the Corgi & charge pet-prep fee',
        riskHint: '[Extra fee revenue & higher VC today · 50/50 viral cute vs neighbor noise]',
        outcomeText: 'The Corgi wagged at everyone in the lobby.',
        safeText: 'Super well-behaved! Owner’s social post won you pet-friendly regulars!',
        triggeredText: 'Barking around midnight drew a mild neighbor grumble.',
      },
      decline_pet: {
        label: 'B. Stick strictly to pet-free room policy',
        riskHint: '[Zero cash change · Preserves serene quietness]',
        outcomeText: 'Polite refusal kept allergy-sensitive guests happy.',
      },
    },
  },
  former_staff_poach: {
    title: '[New Competitor Tries Poaching Your Star Receptionist]',
    story: 'A rival opening two blocks away offers a fat raise to lure away your top front-desk lead.',
    choices: {
      match_bonus: {
        label: 'A. Offer performance retention bonus & shift lead title',
        riskHint: '[Cash bonus · Multi-day conversion & service lift]',
        outcomeText: 'Your ace receptionist stayed loyal and coached juniors on direct signups!',
      },
      wish_well: {
        label: 'B. Wish them luck & hire a fresh trainee',
        riskHint: '[Zero spend · Brief learning curve dampens service]',
        outcomeText: 'Smooth handover overall, though new trainee needed a couple days to gel.',
      },
      mentor_boost_ad: {
        label: 'C. Offer Industry Academy Partner Scholarship',
        riskHint: '[Watch Ad · Retains star lead free & adds service bonus]',
        outcomeText: 'Career growth perks convinced your lead to turn down the rival!',
      },
    },
  },
  rain_roof_leak: {
    title: '[Terrace Sealant Cracks Before Dusk]',
    story: 'Inspectors spotted aged terrace sealant threatening water seepage down top-floor ceilings.',
    choices: {
      quick_reseal: {
        label: 'A. Bring in emergency waterproofing crew today',
        riskHint: '[Repair cost · Protects rooms & restores facility score]',
        outcomeText: 'Fast sealing kept every top-floor suite dry and spotless.',
      },
      bucket_watch: {
        label: 'B. Wait for sunny weather & watch carefully',
        riskHint: '[Zero upfront cost · Facility wear & slight rating risk]',
        outcomeText: 'Damp spots near the skylight annoyed a late-night guest.',
      },
    },
  },
  night_bar_noise: {
    title: '[Craft Beer Bar Downstairs Hosts Late Live Band]',
    story: 'Bass lines from the ground-floor pub are booming up through street-facing floorboards.',
    choices: {
      bar_voucher: {
        label: 'A. Negotiate early curfew & offer complimentary nightcap passes',
        riskHint: '[Small hospitality outlay · Wins cool reviews & regulars]',
        outcomeText: 'Guests loved the cozy hangout vibe and lowered acoustics after midnight!',
      },
      ignore_bar: {
        label: 'B. Do nothing and trust your windows',
        riskHint: '[Zero cost · Rating drops unless soundproofed]',
        outcomeText: 'Soundproofing handles it nicely; unshielded rooms heard the encore.',
      },
    },
  },
  corporate_team_building: {
    title: '[Indie Game Studio Requests Daytime Lobby Buyout]',
    story: 'A local startup wants to rent your lobby lounge for a closed-door sprint offsite.',
    choices: {
      rent_lobby: {
        label: 'A. Host the sprint & offer day-use rest rooms',
        riskHint: '[Guaranteed cash revenue · Slight lobby bustle]',
        outcomeText: 'Whiteboards and cold brews kept everyone energized—easy extra margin!',
      },
      decline_lobby: {
        label: 'B. Keep lobby serene for overnight guests',
        riskHint: '[Zero cash · Subtle rating appreciation]',
        outcomeText: 'Regulars appreciated the quiet morning lounge.',
      },
    },
  },
  review_brushing_agent: {
    title: '[Shady Review-Boosting Agency DMs You]',
    story: 'An underground agency pitches 20 glowing fake photos to pump your platform score overnight.',
    choices: {
      reject_brushing: {
        label: 'A. Block them & rely on authentic guest service',
        riskHint: '[Zero risk · Steady genuine rating gain]',
        outcomeText: 'Authentic hospitality ages well and builds real repeat travelers.',
      },
      buy_fake_reviews: {
        label: 'B. Gamble on buying fake 5-star reviews',
        riskHint: '[Cash outlay · High risk of platform anti-fraud throttle & score slash]',
        outcomeText: 'Fake reviews rolled in—now watch the fraud filters...',
        safeText: 'Somehow slipped past detection briefly, lifting displayed score.',
        triggeredText: 'Caught red-handed! Platform purged fakes, slashed rating & throttled traffic!',
      },
    },
  },
  vintage_photo_viral: {
    title: '[Brass Floor Signs Go Viral on Local Feeds]',
    story: 'A retro photo of your brass elevator plates just hit trending—tourists keep asking to snap pics.',
    choices: {
      set_photo_spot: {
        label: 'A. Set up a neat portrait spotlight & QR check-in',
        riskHint: '[Small prop expense · Multi-day demand surge & new direct members]',
        outcomeText: 'Travelers queued gracefully for portraits and joined your membership!',
      },
      stay_lowkey: {
        label: 'B. Keep corridors plain & undisturbed',
        riskHint: '[Zero cost · Mild spillover buzz]',
        outcomeText: 'Steady quiet corridors with a light trickle of curious guests.',
      },
    },
  },
  restaurant_food_critic: {
    title: '[Gourmet Blogger Visits Your Bistro]',
    story: 'A well-known culinary reviewer quietly booked a table at your downstairs Western bistro.',
    choices: {
      chef_tasting: {
        label: 'A. Present the chef’s seasonal tasting plate & wine pairing',
        riskHint: '[Ingredient outlay · Boosts fair room rate, rating & multi-day demand]',
        outcomeText: 'Their glowing culinary thread doubled foot traffic for dinner and rooms!',
      },
      standard_menu: {
        label: 'B. Serve standard menu consistently',
        riskHint: '[Zero extra cost · Mild rating appreciation]',
        outcomeText: 'Clean execution still earned a friendly nod.',
      },
    },
  },
  branch_corporate_contract: {
    title: '[Multi-City Corporate Travel Contract]',
    story: 'Seeing your sister branch, a regional firm wants a cross-city direct travel contract.',
    choices: {
      sign_cross_city: {
        label: 'A. Activate cross-branch member VIP benefits',
        riskHint: '[Onboarding cost · Adds loyal members & raises fair rate anchor]',
        outcomeText: 'Regional executives now book your network first in every city!',
      },
      standard_branch_rate: {
        label: 'B. Offer standard retail booking terms',
        riskHint: '[Zero outlay · Steady organic spillover]',
        outcomeText: 'Kept margins simple with modest new signups.',
      },
    },
  },
  renovation_magazine_feature: {
    title: '[Architecture Journal Features Your Redesigned Suites]',
    story: 'A design magazine requests permission to feature your newly renovated interiors.',
    choices: {
      open_shoot: {
        label: 'A. Prep a signature suite for professional photography',
        riskHint: '[Small prep outlay · Boosts fair price, rating & multi-day demand]',
        outcomeText: 'Editorial spreads made your rooms an aspirational stay!',
      },
      send_pr_photos: {
        label: 'B. Share existing high-res gallery shots instead',
        riskHint: '[Zero room interruption · Modest member growth]',
        outcomeText: 'Clean digital mention brought steady curious travelers.',
      },
    },
  },
  housekeeping_peak_rush: {
    title: '[Massive Same-Day Check-Out Turnover Crunch]',
    story: 'Dozens of long-stay suites check out together right before afternoon arrivals.',
    choices: {
      overtime_crew: {
        label: 'A. Pay rapid turnover overtime bonus',
        riskHint: '[Extra labor spend · Keeps all rooms open cleanly]',
        outcomeText: 'Every suite sparkled before 2 PM check-in opened!',
      },
      stall_turnover: {
        label: 'B. Let cleaning run slow & hold several rooms offline today',
        riskHint: '[Zero cash outlay · Fewer sellable rooms today & rating drop]',
        outcomeText: 'Late turnarounds left afternoon arrivals waiting.',
      },
      cloud_housekeepers_ad: {
        label: 'C. Call On-Demand Housekeeping Strike Team',
        riskHint: '[Watch Ad · Full rooms open & saves supplies today]',
        outcomeText: 'Pro cleaners finished the whole wing in 45 minutes flat!',
      },
    },
  },
  food_poisoning_rumor: {
    title: '[False Rumor Targets Your Hotel Breakfast]',
    story: 'An unverified clip claiming upset stomachs at your breakfast went viral in neighborhood chats.',
    choices: {
      open_kitchen: {
        label: 'A. Stream live open-kitchen inspection & invite health officials',
        riskHint: '[Audit outlay · Clears rumor & wins trust]',
        outcomeText: 'Spotless inspection video went viral and won instant respect!',
      },
      ignore_rumor: {
        label: 'B. Wait quietly for the chatter to die down',
        riskHint: '[Zero upfront cost · Rating hit & lower demand tomorrow]',
        outcomeText: 'Silence let speculation linger into tomorrow’s bookings.',
      },
      influencer_clarify_ad: {
        label: 'C. Invite Local Food Watchdogs to Verify Live',
        riskHint: '[Watch Ad · Protects reputation & slight demand bounce]',
        outcomeText: 'Live taste test proved everything fresh—commenters rallied behind you!',
      },
    },
  },
  power_outage: {
    title: '[District-Wide Evening Power Outage]',
    story: 'Peak-hour grid trip plunged elevators, lobby AC, and hallways into darkness.',
    choices: {
      rent_generator: {
        label: 'A. Rent mobile generator truck immediately',
        riskHint: '[Steep emergency spend · Full comfort maintained]',
        outcomeText: 'Lights flickered back within minutes—guests stayed comfortable.',
      },
      candle_night: {
        label: 'B. Turn it into an acoustic "Candlelight Lounge" evening',
        riskHint: '[Fewer rooms sold today · Charming rating lift]',
        outcomeText: 'Travelers loved the acoustic vibe and posted glowing sunset photos!',
      },
      free_upgrade_wait: {
        label: 'C. Hand out apology breakfast vouchers',
        riskHint: '[Voucher outlay · Softens rating dip & gains member]',
        outcomeText: 'Vouchers smoothed frustration nicely.',
      },
    },
  },
  tour_group_walkin: {
    title: '[Tour Bus Pulls Up Unannounced]',
    story: 'A coach carrying 20+ travelers stopped outside asking for instant group room deals.',
    choices: {
      take_tour: {
        label: 'A. Offer attractive group discount to sweep inventory',
        riskHint: '[Big demand surge today · Packed house]',
        outcomeText: 'Lobby buzzed as the whole coach checked in cleanly!',
      },
      upsell_tour: {
        label: 'B. Hold regular price & bundle welcome breakfast boxes',
        riskHint: '[Extra package revenue · Mild demand lift]',
        outcomeText: 'Tour leader happily added breakfast packs for everyone.',
      },
    },
  },
  chef_quits: {
    title: '[Breakfast Lead Walks Out at 7 AM]',
    story: 'Your kitchen morning lead texted "I quit" right as early guests headed downstairs.',
    choices: {
      hire_temp_chef: {
        label: 'A. Hire an emergency relief chef at surge rates',
        riskHint: '[Urgent staffing expense · Seamless guest breakfast]',
        outcomeText: 'Relief chef kept hot omelets flowing seamlessly!',
      },
      simple_breakfast: {
        label: 'B. Switch to light cold continental boxes today',
        riskHint: '[Saves variable cost today · Mild rating dip]',
        outcomeText: 'Cold pastries got guests fed though coffee crowd missed hot dishes.',
      },
    },
  },
  bridal_booking: {
    title: '[Wedding Planner Requests Full-Floor Block]',
    story: 'A local wedding planner wants to block an entire floor for weekend bridal preparations.',
    choices: {
      bridal_deal: {
        label: 'A. Accept floor block & arrange romantic decor',
        riskHint: '[Big buyout fee & rating boost · Fewer spot rooms today]',
        outcomeText: 'Wedding photos looked incredible and brought glowing word of mouth!',
      },
      bridal_pass: {
        label: 'B. Keep floors open for quiet independent travelers',
        riskHint: '[Full room availability · Gentle steady praise]',
        outcomeText: 'Regulars enjoyed uninterrupted tranquility.',
      },
    },
  },
  health_inspection_surprise: {
    title: '[Unannounced Hygiene Spot Check]',
    story: 'Two municipal inspectors walked straight into the lobby for an impromptu audit.',
    choices: {
      open_all_rooms: {
        label: 'A. Escort inspectors transparently & fix minor tags fast',
        riskHint: '[Compliance spend · Boosts guest trust]',
        outcomeText: 'Earned an A-grade hygiene badge right on your front counter!',
      },
      stall_inspection: {
        label: 'B. Stall paperwork and hope they rush out',
        riskHint: '[Heavy penalty fine risk · Reputation drop]',
        outcomeText: 'Stalling backfired cleanly—an administrative fine arrived immediately.',
      },
    },
  },
  local_festival_bazaar: {
    title: '[Night Market Opens Outside Your Front Doors]',
    story: 'Street stalls and lanterns lit up the avenue right in front of your hotel tonight.',
    choices: {
      sell_snacks: {
        label: 'A. Set up an artisanal tea & snack stand outside',
        riskHint: '[Net stand revenue · Boosts walk-in discovery today]',
        outcomeText: 'Visitors queuing for iced tea happily booked rooms on the spot!',
      },
      just_watch: {
        label: 'B. Keep courtyard doors closed for peaceful sleep',
        riskHint: '[Quiet comfort · Modest rating bump]',
        outcomeText: 'Guests appreciated the calm oasis steps away from the festival.',
      },
    },
  },
  rival_poaches_staff: {
    title: '[Rival Tries Recruiting Your Chief Butler]',
    story: 'A competing hotel offered double salary to tempt away your signature guest concierge.',
    choices: {
      counter_raise: {
        label: 'A. Match package & empower concierge team leadership',
        riskHint: '[Retention spend · Multi-day demand & loyalty glow]',
        outcomeText: 'Your star butler stayed and elevated lobby warmth even higher!',
      },
      let_go: {
        label: 'B. Accept departure & onboard replacement',
        riskHint: '[Zero upfront cost · Brief service dip tomorrow]',
        outcomeText: 'New hire needed a shift or two to catch up.',
      },
    },
  },
  lost_wallet: {
    title: '[Lost Cash-Stuffed Wallet Found in Lobby Sofa]',
    story: 'Housekeeping turned in a thick wallet packed with ID cards and emergency travel cash.',
    choices: {
      return_wallet: {
        label: 'A. Track down owner immediately & return intact',
        riskHint: '[Builds deep trust · Big rating & loyal member gain]',
        outcomeText: 'Overjoyed guest wrote a viral tribute post to your integrity!',
      },
      tempt_keep: {
        label: 'B. File formal report & hand cleanly to local police',
        riskHint: '[By-the-book safe handling · Modest praise]',
        outcomeText: 'Handled cleanly with zero administrative risk.',
      },
    },
  },
  water_heater_failure: {
    title: '[Hot Water Boiler Trips Across Three Floors]',
    story: 'At 7 AM rush hour, three floors suddenly ran lukewarm during morning showers.',
    choices: {
      urgent_repair: {
        label: 'A. Pay rush plumber dispatch right now',
        riskHint: '[Repair cost · Restores hot water before complaints]',
        outcomeText: 'Boilers roared back within 30 minutes!',
      },
      cold_shower_discount: {
        label: 'B. Issue partial refunds & apology vouchers',
        riskHint: '[Voucher outlay · Mild rating & supply hit]',
        outcomeText: 'Discounts eased frustration nicely.',
      },
      plumber_ad: {
        label: 'C. Request Rapid Vendor Warranty Swap',
        riskHint: '[Watch Ad · Zero cash spend & restores rating]',
        outcomeText: 'Emergency warranty team replaced the valve in record time!',
      },
    },
  },
  rate_parity_audit: {
    title: '[OTA Rate-Parity Algorithm Check]',
    story: 'Platform bots flagged that your direct mini-app rate looks cheaper than OTA listings and threatened traffic throttling.',
    choices: {
      sync_parity_pack: {
        label: 'A. Bundle breakfast perk on direct orders to stay parity-compliant',
        riskHint: '[Small amenity expense · Avoids traffic throttling & protects members]',
        outcomeText: 'Room price stayed compliant while direct guests got an extra coffee perk!',
      },
      refuse_parity: {
        label: 'B. Ignore warning & keep undercutting OTA publicly',
        riskHint: '[Zero cost · Triggers multi-day OTA traffic throttle unless immune]',
        outcomeText: 'Platform search engine suppressed your listing rank temporarily.',
      },
    },
  },
};

export function getGeneralEventEn(eventId: string): EventI18nEntry | undefined {
  return GENERAL_EVENTS_EN[eventId];
}

export function fallbackHintFromEffects(flags: {
  cash?: number;
  rep?: number;
  rooms?: number;
  fc?: number;
  vc?: number;
  demand?: number;
  members?: number;
  ad?: boolean;
}): LocalizedText {
  const zh: string[] = [];
  const en: string[] = [];
  if (flags.ad) {
    zh.push('看激励视频破局');
    en.push('Watch ad to resolve');
  } else if ((flags.cash ?? 0) < 0) {
    zh.push('支出现金应对');
    en.push('Spend cash');
  } else if ((flags.cash ?? 0) > 0) {
    zh.push('获得现金收益');
    en.push('Cash inflow');
  }
  if ((flags.rep ?? 0) > 0) {
    zh.push('提升口碑');
    en.push('Boosts rating');
  } else if ((flags.rep ?? 0) < 0) {
    zh.push('存在口碑折损风险');
    en.push('Rating risk');
  }
  if ((flags.rooms ?? 0) > 0) {
    zh.push('短期减少可售房');
    en.push('Fewer rooms temporarily');
  }
  if ((flags.demand ?? 0) > 0) {
    zh.push('拉升客流');
    en.push('Lifts demand');
  } else if ((flags.demand ?? 0) < 0) {
    zh.push('客流可能走弱');
    en.push('Demand dip risk');
  }
  if ((flags.members ?? 0) > 0) {
    zh.push('增加自有会员');
    en.push('Adds members');
  }
  if (zh.length === 0) {
    zh.push('稳妥过关');
    en.push('Steady outcome');
  }
  return {
    zh: `【${zh.join(' · ')}】`,
    en: `[${en.join(' · ')}]`,
  };
}
