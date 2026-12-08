using AstroX.Domain.Entities.Commercial;
using AstroX.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace AstroX.Infrastructure.Persistence.Seed;

public static class AstroXServiceCatalogueSeeder
{
    private const string TermsMonthly =
        "Payment must be made in advance before the beginning of each billing cycle. Services will commence after payment confirmation. Additional work outside the agreed scope will be charged separately. Advertising budgets and third-party subscription fees are excluded.";

    private const string TermsOneTime =
        "50% advance payment to initiate the project. Remaining 50% before final delivery or deployment. Project timelines depend on client feedback and content availability. Additional features and revisions outside the agreed scope will be charged separately.";

    private const string TermsSoftware =
        "Project requirements and features must be approved before development. Payments will be collected according to agreed milestones. Third-party subscriptions, cloud hosting and API charges are additional. Six months of free maintenance for bug fixes relating to the delivered scope; new features are chargeable.";

    private const string TermsAds =
        "Advertising spend is separate from the agency management fee. Clients must provide the necessary advertising account access. Campaign performance depends on budget, competition, audience and market conditions. Specific lead, sales or ROAS results are not guaranteed.";

    private sealed record PkgSeed(string Name, decimal Price, string Description);

    private sealed record ServiceSeed(
        string Name,
        string Category,
        string ShortDescription,
        decimal BasePrice,
        PricingModel PricingModel,
        BillingFrequency BillingFrequency,
        string Terms,
        params PkgSeed[] Packages);

    public static async Task SeedAsync(
        AstroXDbContext db,
        ILogger logger,
        CancellationToken cancellationToken)
    {
        var existingNames = (await db.Services
            .AsNoTracking()
            .Select(s => s.Name)
            .ToListAsync(cancellationToken))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var catalog = BuildCatalog();
        var added = 0;

        foreach (var item in catalog)
        {
            if (existingNames.Contains(item.Name))
                continue;

            var svc = new Service
            {
                Name = item.Name,
                Category = item.Category,
                ShortDescription = item.ShortDescription,
                PricingModel = item.PricingModel,
                BasePrice = item.BasePrice,
                DiscountPercentage = 0m,
                GstPercentage = 18m,
                BillingFrequency = item.BillingFrequency,
                Deliverables = item.Packages.Length > 0
                    ? string.Join("\n", item.Packages.Select(p => $"{p.Name}: {p.Description}"))
                    : item.ShortDescription,
                TermsAndConditions = item.Terms,
                IsActive = true,
            };

            var order = 1;
            foreach (var p in item.Packages)
            {
                svc.Packages.Add(new ServicePackage
                {
                    ServiceId = svc.Id,
                    PackageName = p.Name,
                    Description = p.Description,
                    Price = p.Price,
                    DiscountPercentage = 0m,
                    BillingFrequency = item.BillingFrequency,
                    Deliverables = p.Description,
                    IsActive = true,
                    DisplayOrder = order++,
                });
            }

            await db.Services.AddAsync(svc, cancellationToken);
            added++;
        }

        if (added > 0)
        {
            await db.SaveChangesAsync(cancellationToken);
            logger.LogInformation("Seeded {Count} AstroX Digital Marketing services into catalogue.", added);
        }
    }

    private static IReadOnlyList<ServiceSeed> BuildCatalog() =>
    [
        // 1. Website Development
        new("Professional Business Website Development", "Web Development",
            "Custom-designed, responsive business websites that establish your online presence, showcase your services and generate customer enquiries.",
            25000, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime,
            new("Starter", 15000, "Up to 5 pages, responsive design, contact form and WhatsApp integration."),
            new("Business", 25000, "Up to 8 pages, custom UI, SEO basics, analytics and enquiry integration."),
            new("Premium", 45000, "Advanced UI/UX, animations, advanced SEO setup and custom functionality."),
            new("Enterprise", 75000, "Complex business websites, custom integrations and advanced functionality.")),

        new("Ecommerce Website Development", "Web Development",
            "Build a complete online shopping platform with product management, secure checkout, payment gateway integration and order management.",
            40000, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime,
            new("Starter Store", 40000, "Basic ecommerce store with product catalogue and checkout."),
            new("Business Store", 65000, "Advanced product management, payment integration and shipping setup."),
            new("Premium Store", 100000, "Custom ecommerce design, advanced features and automation."),
            new("Enterprise Store", 150000, "Large-scale ecommerce with custom workflows and integrations.")),

        new("Website Maintenance & Technical Support", "Web Development",
            "Ongoing website maintenance, security monitoring, software updates, backups and technical support to keep your website secure and operational.",
            3000, PricingModel.Monthly, BillingFrequency.Monthly, TermsMonthly,
            new("Basic", 3000, "Updates, basic monitoring and monthly backup."),
            new("Business", 5000, "Updates, backups, security checks and minor content changes."),
            new("Premium", 8000, "Priority support, performance monitoring and regular maintenance."),
            new("Enterprise", 15000, "Advanced maintenance and dedicated technical support.")),

        // 2. Social Media Management
        new("Complete Social Media Management", "Social Media Marketing",
            "End-to-end social media management covering content planning, creative design, reels, captions, publishing and performance tracking to strengthen brand presence and audience engagement.",
            12000, PricingModel.Monthly, BillingFrequency.Monthly, TermsMonthly,
            new("Starter", 8000, "8 posts, 2 reels, captions and scheduling."),
            new("Growth", 12000, "12 posts, 4 reels, content calendar and reporting."),
            new("Premium", 20000, "16 posts, 8 reels, strategy and account management."),
            new("Enterprise", 30000, "20 posts, 12 reels, advanced strategy and management.")),

        new("Instagram Growth & Marketing", "Social Media Marketing",
            "Instagram-focused marketing through strategic content, reels, profile optimization, audience engagement and organic growth activities.",
            8000, PricingModel.Monthly, BillingFrequency.Monthly, TermsMonthly,
            new("Basic", 8000, "Profile optimization and content management."),
            new("Growth", 12000, "Reels strategy, posts and engagement management."),
            new("Advanced", 18000, "Advanced content strategy and growth campaigns."),
            new("Premium", 25000, "Complete Instagram brand management.")),

        new("Professional Graphic Design Services", "Creative Services",
            "High-quality marketing creatives, promotional posters, advertisements, banners and branded visual content designed to communicate your business message effectively.",
            5000, PricingModel.Monthly, BillingFrequency.Monthly, TermsMonthly,
            new("Basic", 5000, "8 static creatives."),
            new("Starter", 8000, "12 static creatives."),
            new("Business", 12000, "20 static creatives."),
            new("Premium", 18000, "30 static creatives.")),

        new("Professional Reels & Video Editing", "Video Production",
            "Engaging short-form video production, reels editing, transitions, subtitles, sound design and promotional videos optimized for social media platforms.",
            5000, PricingModel.Monthly, BillingFrequency.Monthly, TermsMonthly,
            new("Basic", 5000, "4 edited reels."),
            new("Starter", 8000, "8 edited reels."),
            new("Business", 12000, "12 edited reels."),
            new("Premium", 20000, "20 edited reels.")),

        // 3. Performance Marketing
        new("Facebook & Instagram Ads Management", "Performance Marketing",
            "Strategic Facebook and Instagram advertising campaigns designed to generate qualified leads, increase sales, drive website traffic and improve advertising performance through continuous optimization.",
            10000, PricingModel.Monthly, BillingFrequency.Monthly, TermsAds,
            new("Starter", 10000, "Campaign setup, audience targeting and optimization."),
            new("Growth", 15000, "Lead generation, retargeting and creative testing."),
            new("Premium", 25000, "Multiple campaigns, advanced targeting and conversion tracking."),
            new("Enterprise", 40000, "Advanced campaign management and scaling.")),

        new("Google Search & Display Advertising", "Performance Marketing",
            "Google advertising campaign management focused on capturing high-intent customers through search, display, shopping and other suitable advertising formats.",
            12000, PricingModel.Monthly, BillingFrequency.Monthly, TermsAds,
            new("Starter", 12000, "Search campaign setup and optimization."),
            new("Growth", 18000, "Search and display campaign management."),
            new("Premium", 25000, "Advanced campaigns, conversion tracking and remarketing."),
            new("Enterprise", 40000, "Multi-campaign advertising and advanced optimization.")),

        new("Integrated Meta & Google Performance Marketing", "Performance Marketing",
            "Integrated advertising management across Meta and Google platforms with conversion tracking, audience research, campaign optimization and performance reporting.",
            18000, PricingModel.Monthly, BillingFrequency.Monthly, TermsAds,
            new("Starter", 18000, "Meta and Google campaign management."),
            new("Growth", 25000, "Multi-platform campaigns and retargeting."),
            new("Premium", 35000, "Advanced conversion optimization and reporting."),
            new("Enterprise", 50000, "Full-scale performance marketing management.")),

        new("Search Engine Optimization (SEO)", "Organic Growth",
            "Improve website visibility in search engines through technical SEO, keyword research, content optimization, on-page SEO and ethical link-building strategies.",
            10000, PricingModel.Monthly, BillingFrequency.Monthly, TermsMonthly,
            new("Basic SEO", 10000, "Basic keyword research and on-page SEO."),
            new("Growth SEO", 15000, "Technical SEO, keyword optimization and content strategy."),
            new("Premium SEO", 25000, "Advanced SEO, content optimization and link-building."),
            new("Enterprise SEO", 40000, "Large website SEO and advanced organic growth strategy.")),

        new("Business Lead Generation Services", "Performance Marketing",
            "Generate potential customer enquiries using targeted digital campaigns, landing pages, lead forms, audience segmentation and conversion optimization.",
            10000, PricingModel.Monthly, BillingFrequency.Monthly, TermsAds,
            new("Basic", 10000, "One lead generation campaign."),
            new("Growth", 15000, "Multiple campaigns and lead optimization."),
            new("Premium", 25000, "Advanced targeting, retargeting and landing page optimization."),
            new("Enterprise", 40000, "Multi-channel lead generation system.")),

        // 4. Google Business & Street View
        new("Google Business Profile Setup & Optimization", "Local Business Marketing",
            "Establish and optimize your Google Business Profile to improve local search visibility, showcase business information, attract nearby customers and generate enquiries.",
            2999, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime,
            new("Basic", 2999, "Profile setup and basic optimization."),
            new("Business", 4999, "Complete profile optimization, categories and photos."),
            new("Premium", 7999, "Advanced profile optimization and local SEO recommendations."),
            new("Enterprise", 12000, "Multi-location business profile management setup.")),

        new("360° Google Street View Publishing", "Local Business Marketing",
            "Capture and publish immersive 360-degree business interiors and virtual tours to help potential customers explore your business location online.",
            8000, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime,
            new("Basic", 5000, "Basic 360-degree business photography."),
            new("Standard", 8000, "360-degree virtual tour capture and publishing."),
            new("Premium", 12000, "Multiple interior viewpoints and virtual tour publishing."),
            new("Enterprise", 20000, "Large commercial spaces and multi-location projects.")),

        // 5. Influencer Marketing
        new("Influencer Marketing & Creator Collaboration", "Brand Promotion",
            "Plan and execute influencer marketing campaigns by connecting brands with relevant content creators to increase brand awareness, engagement and product visibility.",
            10000, PricingModel.PerCampaign, BillingFrequency.Custom, TermsAds,
            new("Starter", 10000, "Micro-influencer research and one collaboration coordination."),
            new("Growth", 20000, "Multiple creator collaborations and campaign management."),
            new("Premium", 35000, "Multi-influencer campaign planning and execution."),
            new("Enterprise", 50000, "Large-scale influencer campaign management.")),

        // 6. Branding & Creative
        new("Brand Identity & Logo Designing", "Branding",
            "Create a distinctive brand identity through professional logo design, brand colours, typography, visual guidelines and essential brand assets.",
            7500, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime,
            new("Basic", 3999, "Basic logo design with two concepts."),
            new("Starter", 7500, "Logo, colour palette and typography."),
            new("Business", 12000, "Complete brand identity and social media assets."),
            new("Premium", 20000, "Advanced brand identity and brand guidelines.")),

        new("Professional Product Photography", "Creative Services",
            "High-quality product photography for ecommerce platforms, digital advertisements, catalogues and social media promotions.",
            5000, PricingModel.PerCampaign, BillingFrequency.Custom, TermsOneTime,
            new("Basic", 5000, "Up to 5 products with basic editing."),
            new("Standard", 8000, "Up to 10 products with edited images."),
            new("Premium", 15000, "Up to 20 products with creative compositions."),
            new("Enterprise", 25000, "Large product catalogue photography.")),

        new("Business Promotional Video Production", "Video Production",
            "Create professional promotional videos to showcase your brand, products, services and business advantages through engaging visual storytelling.",
            8000, PricingModel.PerCampaign, BillingFrequency.Custom, TermsOneTime,
            new("Basic", 8000, "Short promotional video."),
            new("Standard", 15000, "Concept, shooting and edited promotional video."),
            new("Premium", 25000, "Advanced brand video with creative production."),
            new("Enterprise", 40000, "Complete commercial video production.")),

        // 7. Software & Technology Development
        new("Custom Android Mobile Application Development", "App Development",
            "Develop feature-rich Android applications with modern interfaces, secure authentication, API integrations, database connectivity and scalable application architecture.",
            75000, PricingModel.Custom, BillingFrequency.Custom, TermsSoftware,
            new("Starter", 75000, "Basic business application."),
            new("Business", 150000, "Advanced business app with backend and admin panel."),
            new("Premium", 300000, "Feature-rich application with advanced integrations."),
            new("Enterprise", 500000, "Enterprise-grade custom Android application.")),

        new("Custom iOS Application Development", "App Development",
            "Develop modern iPhone and iPad applications with intuitive user experiences, secure backend connectivity and scalable application functionality.",
            100000, PricingModel.Custom, BillingFrequency.Custom, TermsSoftware,
            new("Starter", 100000, "Basic iOS application."),
            new("Business", 200000, "Business application with backend integration."),
            new("Premium", 350000, "Advanced iOS application."),
            new("Enterprise", 500000, "Complex enterprise iOS solution.")),

        new("React Native Cross-Platform App Development", "App Development",
            "Build Android and iOS applications using a shared React Native codebase, reducing development duplication while maintaining a consistent user experience.",
            125000, PricingModel.Custom, BillingFrequency.Custom, TermsSoftware,
            new("Starter", 125000, "Basic cross-platform application."),
            new("Business", 200000, "Business app with backend and admin panel."),
            new("Premium", 350000, "Advanced app with integrations and automation."),
            new("Enterprise", 600000, "Large-scale application with complex workflows.")),

        new("Custom SaaS Product Development", "Software Development",
            "Design and develop scalable Software-as-a-Service platforms with multi-user architecture, subscription management, admin dashboards, role-based access control and secure cloud infrastructure.",
            150000, PricingModel.Custom, BillingFrequency.Custom, TermsSoftware,
            new("MVP", 150000, "Core product with essential features."),
            new("Business", 300000, "Complete SaaS platform with user and admin modules."),
            new("Premium", 500000, "Advanced SaaS with automation and integrations."),
            new("Enterprise", 800000, "Scalable enterprise SaaS architecture.")),

        new("Custom CRM Software Development", "Software Development",
            "Develop customized customer relationship management systems to manage leads, contacts, sales pipelines, quotations, invoices, employee activities and business operations.",
            50000, PricingModel.Custom, BillingFrequency.Custom, TermsSoftware,
            new("Starter", 50000, "Lead and contact management."),
            new("Business", 100000, "Leads, quotations, invoices and employee management."),
            new("Premium", 200000, "Advanced CRM with automation and reporting."),
            new("Enterprise", 400000, "Fully customized business CRM platform.")),

        new("Custom Business Software Development", "Software Development",
            "Develop tailored software solutions to automate business operations, streamline workflows, manage data and solve specific operational challenges.",
            75000, PricingModel.Custom, BillingFrequency.Custom, TermsSoftware,
            new("Basic", 75000, "Small custom business application."),
            new("Business", 150000, "Workflow-based business software."),
            new("Premium", 300000, "Advanced software with integrations."),
            new("Enterprise", 500000, "Large-scale custom software solutions.")),

        // 8. WhatsApp & Business Automation
        new("WhatsApp Business API Setup & Integration", "Business Automation",
            "Integrate the official WhatsApp Business Platform with your business systems to enable automated customer communication, notifications and scalable messaging workflows.",
            8000, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime,
            new("Basic", 8000, "Initial WhatsApp API integration."),
            new("Business", 15000, "API integration with customer workflows."),
            new("Premium", 25000, "Advanced integration and automation."),
            new("Enterprise", 40000, "Complex multi-system integration.")),

        new("WhatsApp Chatbot & Workflow Automation", "Business Automation",
            "Automate customer interactions using WhatsApp chatbots, automated replies, lead qualification, appointment booking, order updates and customer follow-up workflows.",
            15000, PricingModel.Custom, BillingFrequency.Custom, TermsSoftware,
            new("Starter", 15000, "Welcome messages, basic chatbot and FAQs."),
            new("Business", 25000, "Lead capture, customer follow-ups and automated replies."),
            new("Premium", 40000, "Advanced chatbot, CRM and order integration."),
            new("Enterprise", 75000, "Complex automation and custom integrations.")),

        new("Business Process & CRM Automation", "Business Automation",
            "Automate repetitive business operations through CRM workflows, automated reminders, lead assignments, customer follow-ups, notifications and integrated business processes.",
            15000, PricingModel.Custom, BillingFrequency.Custom, TermsSoftware,
            new("Basic", 15000, "Basic workflow automation."),
            new("Business", 25000, "Lead and customer workflow automation."),
            new("Premium", 50000, "Advanced multi-step business automation."),
            new("Enterprise", 100000, "Complete custom automation architecture.")),

        new("Email Marketing & Automation", "Business Automation",
            "Create automated email marketing campaigns for customer engagement, lead nurturing, promotional communication, abandoned cart recovery and customer retention.",
            8000, PricingModel.Monthly, BillingFrequency.Monthly, TermsMonthly,
            new("Starter", 8000, "Basic email campaigns and templates."),
            new("Business", 12000, "Automated email sequences and segmentation."),
            new("Premium", 20000, "Advanced customer journeys and reporting."),
            new("Enterprise", 35000, "Complex email automation and integrations.")),

        // 9. Additional Digital Services (29-50)
        new("Landing Page Development", "Web Development", "High-converting campaign landing page with lead form and WhatsApp integration.", 8000, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime),
        new("Website Redesign", "Web Development", "Modern UI/UX refresh, mobile responsiveness and speed upgrade for existing websites.", 15000, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime),
        new("Website Speed Optimization", "Web Development", "Core Web Vitals, caching, image compression and performance tuning.", 5000, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime),
        new("YouTube Channel Management", "Social Media", "Channel optimization, thumbnails, SEO tags, publishing and analytics.", 8000, PricingModel.Monthly, BillingFrequency.Monthly, TermsMonthly),
        new("YouTube Video Editing", "Video Production", "Per-video editing with cuts, B-roll, captions, motion graphics and sound design.", 1500, PricingModel.PerCampaign, BillingFrequency.Custom, TermsOneTime),
        new("Social Media Advertisement Creatives", "Creative Services", "Monthly ad creative packs tailored for Meta and Google ad campaigns.", 3000, PricingModel.Monthly, BillingFrequency.Monthly, TermsMonthly),
        new("Brochure & Catalogue Designing", "Creative Services", "Print and digital company brochures and product catalogues.", 2500, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime),
        new("Menu Card Designing", "Creative Services", "Custom restaurant, cafe and hospitality menu card design.", 1500, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime),
        new("Business Presentation Designing", "Creative Services", "Executive pitch decks and client business presentations.", 3000, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime),
        new("Local SEO", "Organic Growth", "Google Maps ranking, local citations and area-targeted search optimization.", 8000, PricingModel.Monthly, BillingFrequency.Monthly, TermsMonthly),
        new("Google Analytics & Conversion Tracking", "Analytics", "GA4, Google Tag Manager and conversion event setup.", 5000, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime),
        new("Meta Pixel & CAPI Integration", "Analytics", "Meta Pixel and server-side Conversions API tracking setup.", 5000, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime),
        new("Ecommerce Conversion Optimization", "Performance Marketing", "Checkout funnel optimization, A/B testing and ROAS improvement.", 10000, PricingModel.Monthly, BillingFrequency.Monthly, TermsAds),
        new("Remarketing Campaign Management", "Performance Marketing", "Cross-platform retargeting ads for cart abandoners and past visitors.", 8000, PricingModel.Monthly, BillingFrequency.Monthly, TermsAds),
        new("Online Reputation Management", "Local Business Marketing", "Review monitoring, response strategy and brand sentiment improvement.", 8000, PricingModel.Monthly, BillingFrequency.Monthly, TermsMonthly),
        new("Digital Marketing Consultation", "Consulting", "1-on-1 strategy audit, growth roadmap and ad account review session.", 2500, PricingModel.PerCampaign, BillingFrequency.Custom, TermsOneTime),
        new("Website Hosting Management", "Technical Support", "Managed cloud hosting, SSL, uptime monitoring and DNS administration.", 2000, PricingModel.Monthly, BillingFrequency.Monthly, TermsMonthly),
        new("API Development & Integration", "Software Development", "Custom REST APIs, webhooks and third-party software integrations.", 15000, PricingModel.Custom, BillingFrequency.Custom, TermsSoftware),
        new("Admin Dashboard Development", "Software Development", "Custom internal web dashboards, analytics and role-based controls.", 25000, PricingModel.Custom, BillingFrequency.Custom, TermsSoftware),
        new("Payment Gateway Integration", "Software Development", "Razorpay, Stripe or PayU checkout and webhook integration.", 5000, PricingModel.OneTime, BillingFrequency.OneTime, TermsOneTime),
        new("Inventory Management Software", "Software Development", "Custom stock tracking, warehouse, billing and supplier management.", 50000, PricingModel.Custom, BillingFrequency.Custom, TermsSoftware),
        new("Appointment Booking System", "Software Development", "Online slot booking, calendar sync and automated client reminders.", 25000, PricingModel.Custom, BillingFrequency.Custom, TermsSoftware),
    ];
}
