import { p, h, list, keys, table, shot, dg, quiz, checklist, flips, code, tip, analogy, warn, talk, ask, fresh, DOCS, BILLING, GHES_DOCS } from "./blocks.mjs";

export const ops = [
  {
    id: "actions",
    title: "GitHub Actions & runners",
    icon: "workflow",
    time: 30,
    summary: "CI/CD built into GitHub: workflows, runner choices, governance at scale and how minutes are billed.",
    outcomes: [
      "Read a simple workflow file",
      "Choose the right runner for a customer",
      "Govern Actions with policies, runner groups and OIDC",
      "Explain how Actions minutes are billed",
    ],
    lessons: [
      {
        id: "basics",
        title: "Workflows in 5 minutes",
        blocks: [
          p("**GitHub Actions** automates anything that happens in a repo: building, testing, deploying, labelling issues. You describe the automation in a YAML file under `.github/workflows/`."),
          list([
            "**Workflow** — the whole automation file.",
            "**Event** — what triggers it, such as `push` or `pull_request`.",
            "**Job** — a group of steps that runs on one runner.",
            "**Step** — a single command or a reusable **action** from the Marketplace.",
            "**Runner** — the machine that does the work.",
          ]),
          code(`name: CI
on: [pull_request]          # event
jobs:
  test:                     # job
    runs-on: ubuntu-latest  # runner
    steps:
      - uses: actions/checkout@v4      # a reusable action
      - run: npm ci && npm test        # a shell command`, ".github/workflows/ci.yml"),
          analogy("Think of it like…", "A recipe card. The **event** is \"when guests arrive\", **jobs** are dishes, **steps** are recipe lines, and the **runner** is the kitchen."),
          tip("Reuse, don't repeat", "**Reusable workflows** and **composite actions** let a platform team publish a standard pipeline that hundreds of repos call with one line."),
          quiz("In a workflow, what is `runs-on: ubuntu-latest`?", ["The trigger event", "The runner the job runs on", "A Marketplace action", "A secret"], 1, "`runs-on` picks the **runner** — here a GitHub-hosted Ubuntu machine."),
          keys(["Workflows live in `.github/workflows/`.", "Event → jobs → steps, on a runner.", "Reusable workflows standardise CI/CD at scale."]),
        ],
      },
      {
        id: "runners",
        title: "Choosing runners",
        blocks: [
          table(["Runner type", "What it is", "Good for"], [
            ["**Standard GitHub-hosted**", "Fresh Linux, Windows or macOS VM per job, managed by GitHub", "Most teams — zero maintenance"],
            ["**Larger runners**", "GitHub-hosted with more CPU/RAM, GPUs, ARM, **static IPs** or **Azure private networking**", "Big builds, IP allow lists, private resources"],
            ["**Self-hosted**", "Your own machines, registered with GitHub", "Special hardware, on-prem networks, GHES"],
            ["**Actions Runner Controller (ARC)**", "Autoscaling self-hosted runners on Kubernetes", "Platform teams running at scale"],
          ]),
          dg("runnerPicker", "Which runner should they use?", "Answer the questions"),
          shot("hosted-runner-mgmt", "Managing GitHub-hosted larger runners and their runner groups.", "github.com/enterprises/avocado-corp/settings/actions/hosted-runners", `${DOCS}/actions/concepts/runners/larger-runners`),
          shot("actions-vnet-injected-larger-runners-architecture", "Azure private networking places GitHub-hosted runners inside the customer's Azure virtual network.", "docs.github.com", `${DOCS}/admin/configuring-settings/configuring-private-networking-for-hosted-compute-products/about-azure-private-networking-for-github-hosted-runners-in-your-enterprise`),
          warn("Azure private networking", "Works with **larger runners** only, and you can't combine it with static IPs — the runner uses the customer's network instead."),
          quiz("Builds must reach a database inside a private Azure network, without managing servers. Best option?", ["Standard hosted runners", "Larger runners with Azure private networking", "A laptop as a self-hosted runner", "GitHub Pages"], 1, "**Larger runners with Azure private networking** reach private resources while GitHub still manages the machines."),
          keys(["Start with GitHub-hosted runners.", "Larger runners add power, static IPs and private networking.", "Self-hosted/ARC for special needs and GHES."]),
        ],
      },
      {
        id: "governance",
        title: "Governing Actions at scale",
        blocks: [
          list([
            "**Allowed actions policy** — allow all actions, only GitHub-made and verified creators, or a specific allow list.",
            "**Required workflows** — use **rulesets** to require a workflow (e.g. a security scan) to pass before merging, across many repos.",
            "**Runner groups** — control which orgs and repos may use which runners.",
            "**Environments** — add required reviewers, wait timers and branch rules before deploying to production.",
            "**OpenID Connect (OIDC)** — workflows get short-lived cloud credentials from AWS, Azure or GCP. No long-lived secrets stored in GitHub.",
            "**Artifact attestations** — sign build outputs so you can prove where and how software was built (supply-chain provenance).",
          ]),
          analogy("OIDC, simply", "Instead of keeping a permanent key to the cloud under the doormat (a stored secret), the workflow shows its GitHub-issued ID at the door each time and gets a key that expires in minutes."),
          talk("SE talk track", "\"Your platform team defines the golden pipeline once — approved actions, required checks, OIDC to the cloud — and every repo inherits it.\""),
          quiz("Which removes the need to store long-lived cloud keys in GitHub secrets?", ["Environments", "OIDC", "Runner groups", "Reusable workflows"], 1, "**OIDC** issues short-lived cloud credentials to each workflow run."),
          keys(["Restrict which actions may run.", "Require workflows with rulesets.", "Use OIDC and attestations for secure delivery."]),
        ],
      },
      {
        id: "billing",
        title: "How Actions is billed",
        blocks: [
          p("Public repositories use standard GitHub-hosted runners for free. For private repositories, plans include a monthly compute allowance and storage. Runner costs are deducted from the allowance at each runner's rate:"),
          table(["", "GitHub Enterprise"], [
            ["Included compute / month", "**$300** (about 50,000 standard Linux minutes)"],
            ["Included storage", "**50 GB** (shared by Actions artifacts and Packages)"],
            ["Runner rates", "Windows and macOS cost more per minute than Linux"],
            ["Larger runners", "Can draw from included compute on GitHub Team and Enterprise Cloud; public-repo use is billed"],
          ]),
          p("After the included compute amount is used, additional usage is billed at the runner's rate and appears on the **Usage** page. You can cap metered usage with **budgets** (see the Billing module)."),
          fresh("2026 pricing changes", ["GitHub-hosted runner prices dropped by up to **39%** on 1 January 2026.", "Self-hosted runner billing has been under review — always check the current [Actions billing docs](" + BILLING + "/concepts/product-billing/github-actions) before quoting."]),
          quiz("How is Actions compute usage charged against an included allowance?", ["Every runner minute costs the same", "Each runner's rate is deducted from the dollar allowance", "Only self-hosted runners use the allowance", "Larger runners always use a separate allowance"], 1, "GitHub converts runner usage at its per-minute rate and deducts the cost from the shared dollar allowance."),
          keys(["Enterprise Cloud includes $300 Actions compute, roughly 50,000 standard Linux minutes.", "Runner types have different per-minute rates.", "Larger runners may use included compute on eligible plans; public-repo use is billed."]),
        ],
      },
    ],
  },

  {
    id: "copilot",
    title: "GitHub Copilot for business",
    icon: "copilot",
    time: 30,
    summary: "Copilot's surfaces, Business vs Enterprise plans, AI credits, seat management, AI controls and metrics.",
    outcomes: [
      "Name Copilot's main surfaces",
      "Compare Copilot Business, Enterprise and Copilot access",
      "Explain AI credits and how to control spend",
      "Manage seats, policies and models",
      "Measure adoption with usage metrics",
    ],
    lessons: [
      {
        id: "surfaces",
        title: "Where Copilot shows up",
        blocks: [
          p("Copilot is an AI pair programmer that now works far beyond the editor. Flip each card to learn a surface."),
          flips([
            { front: "Code completions", sub: "In the IDE", back: "Suggests code as you type in VS Code, Visual Studio, JetBrains, Xcode and more. Completions and next edit suggestions don't use AI credits." },
            { front: "Copilot Chat", sub: "IDE, github.com, mobile", back: "Ask questions about code, explain errors, generate tests — in the editor or on github.com." },
            { front: "Agent mode", sub: "In the IDE", back: "Copilot plans and makes multi-file changes, runs commands and iterates until the task is done." },
            { front: "Copilot cloud agent", sub: "On GitHub", back: "Assign an issue to Copilot. It works in a secure Actions-powered environment and opens a pull request for review." },
            { front: "Copilot code review", sub: "In pull requests", back: "Request Copilot as a reviewer to get feedback and suggested changes on a PR." },
            { front: "Copilot CLI & app", sub: "Terminal and desktop", back: "Agentic coding in the terminal and in the Copilot app, with access to repos, tools and MCP servers." },
          ]),
          fresh("Renamed", "\"Copilot coding agent\" is now called **Copilot cloud agent**."),
          quiz("A developer assigns a GitHub issue to Copilot and later reviews a pull request. Which surface?", ["Code completions", "Copilot cloud agent", "Copilot Chat on mobile", "Content exclusions"], 1, "**Copilot cloud agent** works on assigned issues and opens a PR."),
          keys(["Completions, chat, agent mode, cloud agent, code review, CLI.", "Copilot coding agent → Copilot cloud agent.", "Completions don't use AI credits."]),
        ],
      },
      {
        id: "plans",
        title: "Plans & AI credits",
        blocks: [
          table(["Plan", "List price", "Included AI credits", "Highlights"], [
            ["**Copilot Business**", "$19 / user / month", "1,900 per user, pooled", "All core features with org-level controls"],
            ["**Copilot Enterprise**", "$39 / user / month", "3,900 per user, pooled", "More credits plus enterprise-only features"],
            ["**Copilot access**", "$0 with GitHub Enterprise Cloud ($10 standalone)", "None — pay as you go", "A seat with access; all AI usage billed as credits"],
          ]),
          h("AI credits, simply"),
          list([
            "**1 AI credit = $0.01.** Chat, agents and code review consume credits based on the model and work done.",
            "Credits are **pooled** across the enterprise, so heavy and light users balance out.",
            "Usage beyond the pool is billed as **paid usage** — capped by **budgets**.",
            "Code completions and next edit suggestions **don't** consume credits.",
          ]),
          warn("Copilot access details", ["Arranged through the GitHub account team (from 28 Oct 2026).", "Applies to the whole enterprise and can't be mixed with Business or Enterprise.", "The **AI credits paid usage** policy must stay enabled.", "Network allow lists must include `*.enterprise.githubcopilot.com`."]),
          shot("premium-request-analytics-chart-download", "AI usage analytics show consumption over time and can be downloaded.", "github.com/enterprises/avocado-corp/billing/usage", `${BILLING}/concepts/product-billing/github-copilot-licenses`),
          quiz("How many AI credits are included per Copilot Enterprise user each month?", ["300", "1,900", "3,900", "Unlimited"], 2, "Copilot Enterprise includes **3,900** pooled credits per user (Business includes 1,900)."),
          keys(["Business $19 (1,900 credits); Enterprise $39 (3,900).", "1 credit = $0.01, pooled across the enterprise.", "Control paid usage with budgets."]),
        ],
      },
      {
        id: "controls",
        title: "Seats, policies & AI controls",
        blocks: [
          p("Enterprise owners decide **who** gets Copilot and **what** it can do."),
          list([
            "**Assign seats** to whole organizations, or directly to users and **enterprise teams**.",
            "**AI Controls** — one place to manage Copilot features, agents and models across the enterprise.",
            "The single **Copilot in the cloud** policy governs cloud-based agents like the cloud agent and code review.",
            "**Model policies** — enable or disable specific AI models.",
            "**Content exclusions** — stop Copilot using particular files or repos as context.",
            "**MCP policies** — control which Model Context Protocol servers agents can use.",
          ]),
          shot("enterprise-level-seat-view", "The enterprise Copilot page shows seat assignment and usage.", "github.com/enterprises/avocado-corp/settings/copilot", `${DOCS}/copilot/how-tos/administer-copilot/manage-for-enterprise`),
          tip("Data & trust", "On Business and Enterprise plans, prompts and code aren't used to train models. Point security teams to the **GitHub Copilot Trust Center**."),
          quiz("A customer wants Copilot to ignore files containing proprietary algorithms. Which feature?", ["Model policies", "Content exclusions", "Budgets", "Runner groups"], 1, "**Content exclusions** stop Copilot using specified files and repos as context."),
          keys(["Assign seats to orgs, users or enterprise teams.", "AI Controls centralise features, agents and models.", "Content exclusions protect sensitive files."]),
        ],
      },
      {
        id: "metrics",
        title: "Measuring adoption",
        blocks: [
          p("Leaders want to know: are people using Copilot, and is it helping? Two main sources:"),
          list([
            "**Copilot usage metrics dashboard** — active users, feature usage, acceptance rates and language and model breakdowns at enterprise level.",
            "**Usage metrics API** — export the same data to Power BI or other tools.",
          ]),
          shot("copilot-usage-overview-enterprise", "The enterprise Copilot usage dashboard summarises adoption and engagement.", "github.com/enterprises/avocado-corp/insights/copilot", `${DOCS}/copilot/concepts/copilot-metrics`),
          talk("SE talk track", "\"Measure adoption first — active and engaged users — then outcomes like PR cycle time. Usage without enablement rarely sticks.\""),
          ask("Discovery questions", ["How will you measure success in 90 days?", "Who champions developer enablement?", "Which teams pilot first?"]),
          quiz("Where would a customer pull Copilot usage data into Power BI?", ["The audit log", "The Copilot usage metrics API", "Security overview", "The billing invoice"], 1, "The **Copilot usage metrics API** exports adoption data for BI tools."),
          keys(["Track active and engaged users first.", "Dashboard for quick views, API for BI.", "Pair metrics with enablement programmes."]),
        ],
      },
    ],
  },

  {
    id: "audit",
    title: "Audit, compliance & streaming",
    icon: "log",
    time: 20,
    summary: "The audit log, streaming events to a SIEM, and the compliance reports security teams ask for.",
    outcomes: [
      "Search the enterprise audit log",
      "Explain audit log retention",
      "Set up audit log streaming to a SIEM",
      "Find GitHub's compliance reports",
    ],
    lessons: [
      {
        id: "log",
        title: "The audit log",
        blocks: [
          p("The **audit log** records who did what, and when — such as adding a member, changing a policy or deleting a repo. Enterprise owners can search it from enterprise settings."),
          shot("audit-log-entries", "Searching the enterprise audit log.", "github.com/enterprises/avocado-corp/settings/audit-log", `${DOCS}/admin/monitoring-activity-in-your-enterprise/reviewing-audit-logs-for-your-enterprise/about-the-audit-log-for-your-enterprise`),
          table(["What", "Retention"], [
            ["Audit log events", "**180 days** in the UI and API"],
            ["Git events (clone, fetch, push)", "**7 days** — must be enabled first"],
            ["Longer retention", "Stream to your own storage or SIEM"],
          ]),
          shot("enable-git-events-checkbox", "Git events are off by default — enable them in audit log settings.", "github.com/enterprises/avocado-corp/settings/audit-log", `${DOCS}/admin/monitoring-activity-in-your-enterprise/reviewing-audit-logs-for-your-enterprise/configuring-the-audit-log-for-your-enterprise`),
          tip("Useful extras", "Enable **source IP disclosure** to see IP addresses of enterprise members, and use **token data** to trace which token performed an action."),
          quiz("How long are audit log events kept in the UI?", ["7 days", "90 days", "180 days", "Forever"], 2, "Audit log events are kept for **180 days**; Git events for 7 days."),
          keys(["Audit log = who did what, when.", "180 days of events; 7 days of Git events.", "Stream for long-term retention."]),
        ],
      },
      {
        id: "streaming",
        title: "Streaming to your SIEM",
        blocks: [
          p("**Audit log streaming** sends events continuously to the customer's own storage or security tools — great for long retention and alerting."),
          dg("auditStream", "Audit log streaming", "Pick a destination"),
          list([
            "Supported destinations: **Amazon S3**, **Azure Blob Storage**, **Azure Event Hubs**, **Datadog**, **Google Cloud Storage** and **Splunk**.",
            "Streaming to **multiple endpoints** at once is in preview.",
            "Also available on GitHub Enterprise Server.",
          ]),
          talk("SE talk track", "\"Your SOC already lives in Splunk or Sentinel — stream GitHub events there and alert on things like policy changes or mass repo deletions.\""),
          quiz("Which is NOT a native audit log streaming destination?", ["Splunk", "Azure Event Hubs", "Amazon S3", "A Slack channel"], 3, "Slack isn't a streaming destination. Supported ones include S3, Azure Blob, Event Hubs, Datadog, GCS and Splunk."),
          keys(["Streaming = continuous export to SIEM/storage.", "Six native destinations.", "Multiple endpoints is in preview."]),
        ],
      },
      {
        id: "compliance",
        title: "Compliance reports",
        blocks: [
          p("Security and procurement teams often ask: \"Is GitHub certified?\" Enterprise owners can download reports themselves from **Enterprise settings → Compliance**:"),
          list([
            "**SOC 1 Type 2** and **SOC 2 Type 2** reports",
            "**ISO/IEC 27001** certificate",
            "Cloud Security Alliance **CAIQ**",
          ]),
          p("Point customers to the **GitHub Trust Center** for security, privacy and AI documentation, and to the [GitHub Enterprise SLA](https://github.com/customer-terms) — **99.9%** quarterly uptime for GHEC."),
          ask("Discovery questions", ["Which frameworks do you report against (SOC 2, ISO 27001, FedRAMP, DORA)?", "Do you need data residency?", "How long must audit data be retained?"]),
          quiz("Where can an enterprise owner download GitHub's SOC 2 report?", ["From GitHub Support only", "Enterprise settings → Compliance", "The Marketplace", "Security overview"], 1, "Reports are self-serve in **Enterprise settings → Compliance**."),
          keys(["SOC 1/2 Type 2 and ISO 27001 are self-serve.", "Trust Center for security and AI docs.", "GHEC SLA is 99.9% per quarter."]),
        ],
      },
    ],
  },

  {
    id: "ghes",
    title: "Running GitHub Enterprise Server",
    icon: "server",
    time: 25,
    summary: "The self-hosted appliance: administration, high availability, upgrades and GitHub Connect.",
    outcomes: [
      "Describe the GHES appliance and admin tools",
      "Explain high availability and disaster recovery",
      "Plan upgrades with the supported-versions window",
      "Connect GHES to GitHub.com with GitHub Connect",
    ],
    lessons: [
      {
        id: "appliance",
        title: "The appliance",
        blocks: [
          p("**GitHub Enterprise Server (GHES)** is a virtual appliance the customer runs in their own data centre or cloud (VMware, Hyper-V, AWS, Azure, GCP, OpenStack). The customer is responsible for infrastructure, backups and upgrades."),
          table(["Tool", "What it's for"], [
            ["**Management Console**", "Web UI for appliance settings: hostname, auth, TLS, email, features"],
            ["**Site admin dashboard**", "Manage users, repos and the instance from the web UI"],
            ["**Administrative shell (SSH, port 122)**", "Command-line utilities like `ghe-config` and `ghe-maintenance`"],
            ["**backup-utils**", "Snapshot backups on a separate host — essential for DR"],
          ]),
          shot("maintenance-tab", "Maintenance mode in the Management Console.", "ghes.octocorp.com/setup/maintenance", `${GHES_DOCS}/admin/administering-your-instance/configuring-maintenance-mode/enabling-and-scheduling-maintenance-mode`),
          shot("site-admin-account-overview", "The site admin view of a user account.", "ghes.octocorp.com/stafftools/users/…", `${GHES_DOCS}/admin/administering-your-instance/administering-your-instance-from-the-web-ui/site-admin-dashboard`),
          quiz("Which port is used for the GHES administrative shell?", ["22", "122", "443", "8443"], 1, "The admin shell is on **port 122**. Port 22 serves Git over SSH."),
          keys(["GHES = customer-hosted appliance.", "Management Console, site admin, admin shell.", "backup-utils is a must."]),
        ],
      },
      {
        id: "ha",
        title: "High availability & DR",
        blocks: [
          p("Because the customer runs GHES, they also design for failure. Press **Fail over** to see what happens."),
          dg("ghesArch", "High availability topology", "Simulate a failure"),
          list([
            "**High availability replica** — a passive copy that stays in sync. Promote it with `ghe-repl-promote` if the primary fails.",
            "**Geo-replication** — active replicas in other regions serve reads closer to users.",
            "**Clustering** — split services across nodes for very large deployments (talk to GitHub first).",
            "**backup-utils** — point-in-time snapshots on separate storage for disaster recovery.",
          ]),
          code(`# On the replica, after the primary has failed
ghe-repl-promote`, "Administrative shell"),
          warn("A replica isn't a backup", "Replication copies mistakes too — a deleted repo is deleted on the replica. Customers need **both** a replica and backups."),
          quiz("Why does a customer need backups even with an HA replica?", ["Replicas are slower", "Replicas copy deletions and corruption", "Backups are required by the license", "Replicas can't be promoted"], 1, "A replica mirrors everything, **including mistakes** — backups let you go back in time."),
          keys(["HA replica + `ghe-repl-promote` for failover.", "Geo-replication for distributed teams.", "Always pair replication with backups."]),
        ],
      },
      {
        id: "upgrades",
        title: "Upgrades & supported versions",
        blocks: [
          p("GitHub ships a new GHES feature release roughly every quarter, with patch releases in between. Each feature release is supported for about a year."),
          table(["Version", "End of support"], [
            ["3.19", "9 Dec 2026"],
            ["3.20", "17 Mar 2027"],
            ["3.21", "11 Jun 2027"],
            ["3.22 (latest — 3.22.6)", "8 Sep 2027"],
          ]),
          tip("Upgrade hygiene", "Take a backup, test in staging, use maintenance mode and the **upgrade assistant**. Upgrading regularly keeps customers on supported, more secure versions with the latest features."),
          warn("Version-sensitive", "Dates are as of December 2026. Always check [GHES releases](" + GHES_DOCS + "/admin/all-releases) before advising a customer."),
          quiz("A customer is on GHES 3.19 in December 2026. What should you advise?", ["Nothing — it's the latest", "Plan an upgrade; 3.19 reaches end of support on 9 Dec 2026", "Downgrade to 3.18", "Move to GitHub Team"], 1, "3.19 reaches **end of support on 9 December 2026** — they should upgrade."),
          keys(["Quarterly feature releases.", "About a year of support each.", "Back up and test before upgrading."]),
        ],
      },
      {
        id: "connect",
        title: "GitHub Connect: hybrid",
        blocks: [
          p("**GitHub Connect** links a GHES instance to a GitHub Enterprise Cloud account, giving server users some cloud benefits:"),
          list([
            "**License sync** — users on both GHES and GHEC count as **one** license.",
            "**Dependabot** — uses the GitHub Advisory Database for alerts on GHES.",
            "**Access to GitHub.com actions** — use Marketplace actions on GHES (or sync them with `actions-sync` for air-gapped instances).",
            "**Unified search** and **unified contributions** across GHES and GitHub.com.",
          ]),
          analogy("Think of it like…", "A secure bridge between the customer's private island (GHES) and the mainland (GitHub.com) — they choose exactly which traffic crosses."),
          quiz("A developer uses both GHES and GHEC. With license sync, how many licenses do they consume?", ["0", "1", "2", "It depends on their role"], 1, "**License sync** de-duplicates users across GHES and GHEC, so they consume **one** license."),
          keys(["GitHub Connect bridges GHES and GHEC.", "License sync avoids double-counting.", "Brings Dependabot and Marketplace actions to GHES."]),
        ],
      },
    ],
  },

  {
    id: "migrate",
    title: "Migrations & rollout",
    icon: "versions",
    time: 20,
    summary: "Moving to GitHub from other platforms, handling mannequins and planning an enterprise rollout.",
    outcomes: [
      "Know which tool migrates what",
      "Explain mannequins and reclaiming them",
      "Describe Enterprise Live Migrations",
      "Lay out a phased migration plan",
    ],
    lessons: [
      {
        id: "gei",
        title: "GitHub Enterprise Importer",
        blocks: [
          p("**GitHub Enterprise Importer (GEI)** moves repositories — including history and, from many sources, pull requests, issues and comments — into GitHub Enterprise Cloud."),
          table(["Source", "Supported"], [
            ["Azure DevOps Cloud", "Yes"],
            ["Bitbucket Server / Data Center 5.14+", "Yes"],
            ["GitHub.com", "Yes"],
            ["GitHub Enterprise Server 3.4.1+", "Yes"],
            ["GHE.com (data residency)", "Yes"],
            ["GitLab", "Yes"],
          ]),
          h("Mannequins"),
          p("Migrated comments and PRs need an author, but the original people may not exist on GitHub yet. GEI creates placeholder users called **mannequins**. Afterwards, admins **reclaim** them — linking each mannequin to the real user's account."),
          shot("mannequin-example", "A mannequin placeholder before it's reclaimed.", "github.com/octocorp/app/pull/7", `${DOCS}/migrations/using-github-enterprise-importer/completing-your-migration-with-github-enterprise-importer/reclaiming-mannequins-for-github-enterprise-importer`),
          quiz("What is a mannequin?", ["A test user for demos", "A placeholder for a migrated user's activity", "A type of runner", "A suspended account"], 1, "Mannequins are **placeholders** for migrated activity, reclaimed later by real users."),
          keys(["GEI migrates repos plus history and metadata.", "Six supported sources.", "Reclaim mannequins after migration."]),
        ],
      },
      {
        id: "more",
        title: "Live migrations & Actions Importer",
        blocks: [
          table(["Tool", "Use it for"], [
            ["**Enterprise Live Migrations**", "Moving from GHES (3.17+) to GHE.com while teams keep working — minimal downtime"],
            ["**GitHub Actions Importer**", "Converting pipelines from Azure DevOps, Bamboo, Bitbucket Pipelines, CircleCI, GitLab, Jenkins and Travis CI into Actions workflows"],
            ["**Git-only import**", "Any Git server — moves code and history but no metadata"],
          ]),
          tip("Expert help", "GitHub Expert Services and partners run large migrations every day. Bring them in early for big or complex moves."),
          quiz("A customer wants to convert 400 Jenkins pipelines to Actions. Which tool?", ["GEI", "GitHub Actions Importer", "Enterprise Live Migrations", "Dependabot"], 1, "**GitHub Actions Importer** converts CI pipelines (including Jenkins) into workflows."),
          keys(["Live Migrations: GHES 3.17+ → GHE.com.", "Actions Importer converts CI pipelines.", "Partners and Expert Services help at scale."]),
        ],
      },
      {
        id: "plan",
        title: "The rollout playbook",
        blocks: [
          p("Successful migrations follow the same shape. Click each phase."),
          dg("migrationPath", "Migration phases", "Click a phase"),
          checklist("migrate-ready", [
            "Inventory repos, pipelines, users and integrations",
            "Decide account model (personal + SAML or EMU) and deployment",
            "Configure SSO, SCIM, policies and rulesets first",
            "Pilot with one friendly team",
            "Run dry-run migrations and time them",
            "Communicate dates and freeze windows",
            "Migrate in waves; reclaim mannequins",
            "Archive or lock the old system",
          ]),
          talk("SE talk track", "\"Land the foundations — identity, policies, security — before moving code. Then each wave lands somewhere safe by default.\""),
          quiz("What should happen before migrating the first wave of repos?", ["Turn off the old system", "Pilot and dry-run migrations", "Delete mannequins", "Buy more storage"], 1, "**Pilots and dry runs** reveal issues and timings before real waves."),
          keys(["Discover → Pilot → Dry run → Waves → Optimise.", "Set up identity and policies first.", "Communicate, then migrate in waves."]),
        ],
      },
    ],
  },

  {
    id: "playbook",
    title: "The SE playbook",
    icon: "briefcase",
    time: 20,
    summary: "Bring it together: discovery questions, handling objections, a winning demo flow and your first 90 days.",
    outcomes: [
      "Run a structured discovery conversation",
      "Handle common objections with confidence",
      "Deliver a story-driven demo",
      "Plan your first 30-60-90 days as an SE",
    ],
    lessons: [
      {
        id: "discovery",
        title: "Discovery questions",
        blocks: [
          p("Great SEs ask before they show. Group questions by theme and listen for pain."),
          table(["Theme", "Questions"], [
            ["Today", "Where does code live today? How many developers? What CI/CD and security tools?"],
            ["Identity", "Which IdP? Do developers need open-source access? Any data residency needs?"],
            ["Security", "How do you find leaked secrets and vulnerabilities today? How long do fixes take?"],
            ["Governance", "Who sets policy? What compliance frameworks apply?"],
            ["AI", "Are developers using AI tools? How do you govern and measure them?"],
            ["Money", "How is the budget owned? Do costs need charging back to business units?"],
            ["Success", "What would make this a success in 90 days? Who signs off?"],
          ]),
          tip("Map to modules", "Every answer points to a module in this guide — identity → IdP, money → budgets and cost centers, AI → Copilot."),
          quiz("What should come before a demo?", ["Pricing", "Discovery", "Migration", "A contract"], 1, "**Discovery** first — so the demo solves their actual problems."),
          keys(["Ask before you show.", "Cover today, identity, security, governance, AI, money, success.", "Find the pain and the decision-maker."]),
        ],
      },
      {
        id: "objections",
        title: "Handling objections",
        blocks: [
          p("Flip each card to see a friendly, honest response."),
          flips([
            { front: "\"We already have a security scanner.\"", sub: "Security", back: "GHAS works where developers are — in the PR, with Autofix. You can upload other tools' SARIF results so everything lives in one place." },
            { front: "\"Cloud isn't allowed for us.\"", sub: "Deployment", back: "Explore why: data residency on GHE.com, EMU, IP allow lists and compliance reports often meet the need. If not, GHES runs on-prem." },
            { front: "\"AI costs feel unpredictable.\"", sub: "Copilot", back: "Pooled AI credits plus budgets at enterprise, org, cost center and user level cap spend — with alerts at 75, 90 and 100%." },
            { front: "\"Migration sounds risky.\"", sub: "Migration", back: "GEI, dry runs, pilots and waves de-risk it. Expert Services and partners have done thousands." },
            { front: "\"Developers will lose freedom.\"", sub: "Governance", back: "Set central guardrails with rulesets and policies; teams move fast inside them." },
            { front: "\"We can't charge back costs.\"", sub: "Billing", back: "Cost centers attribute licenses and usage to business units — and can bill to an Azure subscription." },
          ]),
          talk("Formula", "**Acknowledge** → **ask** a clarifying question → **answer** with a proof point → **check** it landed."),
          keys(["Acknowledge, ask, answer, check.", "Use proof points, not adjectives.", "Be honest about limits."]),
        ],
      },
      {
        id: "demo",
        title: "A demo that tells a story",
        blocks: [
          p("Demos land best as a **day in the life**, not a feature tour. A proven flow:"),
          list([
            "**Assign an issue to Copilot cloud agent** — it opens a pull request.",
            "**Push protection** blocks a secret in a push — show the developer fix.",
            "**Code scanning** flags a vulnerability in the PR; **Copilot Autofix** proposes the fix.",
            "**Dependency review** catches a risky new package.",
            "**Rulesets** require approvals and checks before merge.",
            "**Actions** deploys with OIDC and an environment approval.",
            "Zoom out: **security overview**, **Copilot metrics**, **budgets** and the **audit log** for leaders.",
          ], true),
          tip("Know your audience", "Developers want flow and speed. Security wants coverage and risk reduction. Leaders want visibility, cost control and outcomes."),
          checklist("demo-preflight", [
            "Demo org and repos reset",
            "Seeded secret and vulnerable code ready",
            "Copilot seats and policies enabled",
            "Backup recording in case of network issues",
            "Customer's own pain points mapped to the story",
          ]),
          keys(["Tell a day-in-the-life story.", "Tailor to developers, security and leaders.", "Always run a pre-flight check."]),
        ],
      },
      {
        id: "ninety",
        title: "Your first 30-60-90 days",
        blocks: [
          p("A simple plan to ramp up. Tick items off as you go — your progress is saved."),
          h("First 30 days — learn"),
          checklist("d30", [
            "Finish every module in this academy",
            "Set up a personal demo enterprise",
            "Shadow five customer calls",
            "Read the GitHub Enterprise and GHAS docs landing pages",
          ]),
          h("Days 31–60 — practise"),
          checklist("d60", [
            "Deliver the story demo to your team",
            "Run discovery on a live opportunity",
            "Build an identity and EMU explainer for a customer",
            "Price a deal with seats, GHAS and Copilot",
          ]),
          h("Days 61–90 — lead"),
          checklist("d90", [
            "Own technical wins on your accounts",
            "Lead a proof of concept end to end",
            "Contribute a demo or guide back to the team",
          ]),
          fresh("You made it!", "You now know the big pieces of GitHub Enterprise. Use the **Glossary**, **Flashcards**, **Quiz arena** and **Cheat sheet** to keep it fresh."),
          keys(["Learn → practise → lead.", "Revisit the cheat sheet before calls.", "Keep learning — GitHub ships fast."]),
        ],
      },
    ],
  },
];
