import { QuestionnaireQuestionModel } from '../../model/questionnaire.model';

export const seedQuestionnaireData = async () => {
    try {
        // Check if questions already exist
        const existingQuestions = await QuestionnaireQuestionModel.countDocuments();
        if (existingQuestions > 0) {
            console.log('Questionnaire data already exists');
            return;
        }

        console.log('Starting questionnaire data seeding...');

        // Create questionnaire questions
        const questions = [
            // Artistic Style Questions
            {
                question: "What is your primary artistic style?",
                description: "Select the style that best represents your work",
                type: "multiple_choice",
                category: "art_categories",
                options: [
                    { id: "1", text: "Digital Art", value: "digital_art" },
                    { id: "2", text: "Traditional Painting", value: "traditional_painting" },
                    { id: "3", text: "Photography", value: "photography" },
                    { id: "4", text: "Illustration", value: "illustration" },
                    { id: "5", text: "Mixed Media", value: "mixed_media" },
                    { id: "6", text: "Sculpture", value: "sculpture" },
                    { id: "7", text: "Other", value: "other" }
                ],
                required: true,
                order: 1,
                isActive: true
            },
            {
                question: "How would you describe your artistic approach?",
                description: "Tell us about your creative process",
                type: "text",
                category: "art_categories",
                required: true,
                order: 2,
                isActive: true
            },
            {
                question: "What themes do you explore in your work?",
                description: "Select all that apply",
                type: "multiple_choice",
                category: "art_categories",
                options: [
                    { id: "1", text: "Nature & Landscapes", value: "nature" },
                    { id: "2", text: "Abstract Concepts", value: "abstract" },
                    { id: "3", text: "Human Portraits", value: "portraits" },
                    { id: "4", text: "Urban Life", value: "urban" },
                    { id: "5", text: "Fantasy & Sci-Fi", value: "fantasy" },
                    { id: "6", text: "Cultural Heritage", value: "cultural" },
                    { id: "7", text: "Social Issues", value: "social" }
                ],
                required: true,
                order: 3,
                isActive: true
            },

            // Project Preferences Questions
            {
                question: "What type of projects are you most interested in?",
                description: "Select all that interest you",
                type: "multiple_choice",
                category: "platform_alignment",
                options: [
                    { id: "1", text: "Commercial Branding", value: "commercial_branding" },
                    { id: "2", text: "Book Illustrations", value: "book_illustrations" },
                    { id: "3", text: "Album Artwork", value: "album_artwork" },
                    { id: "4", text: "Web Design", value: "web_design" },
                    { id: "5", text: "Print Media", value: "print_media" },
                    { id: "6", text: "Gaming Assets", value: "gaming_assets" },
                    { id: "7", text: "Fine Art Commissions", value: "fine_art" }
                ],
                required: true,
                order: 4,
                isActive: true
            },
            {
                question: "What is your preferred project timeline?",
                description: "How long do you typically need for projects",
                type: "multiple_choice",
                category: "platform_alignment",
                options: [
                    { id: "1", text: "1-3 days (Quick turnaround)", value: "1-3_days" },
                    { id: "2", text: "1-2 weeks", value: "1-2_weeks" },
                    { id: "3", text: "2-4 weeks", value: "2-4_weeks" },
                    { id: "4", text: "1-2 months", value: "1-2_months" },
                    { id: "5", text: "2+ months (Long-term projects)", value: "2+_months" }
                ],
                required: true,
                order: 5,
                isActive: true
            },

            // Collaboration Questions
            {
                question: "How do you prefer to work with clients?",
                description: "Select your preferred collaboration style",
                type: "multiple_choice",
                category: "platform_alignment",
                options: [
                    { id: "1", text: "Direct communication with client", value: "direct" },
                    { id: "2", text: "Through project manager", value: "project_manager" },
                    { id: "3", text: "Minimal interaction, deliver final work", value: "minimal" },
                    { id: "4", text: "Regular check-ins and feedback", value: "regular_checkins" }
                ],
                required: true,
                order: 6,
                isActive: true
            },
            {
                question: "How comfortable are you with revisions?",
                description: "Rate your flexibility with client feedback",
                type: "rating",
                category: "platform_alignment",
                required: true,
                order: 7,
                isActive: true
            },

            // Business Goals Questions
            {
                question: "What are your primary business goals?",
                description: "Select all that apply",
                type: "multiple_choice",
                category: "motivation",
                options: [
                    { id: "1", text: "Build a strong portfolio", value: "portfolio" },
                    { id: "2", text: "Generate steady income", value: "income" },
                    { id: "3", text: "Gain recognition in the industry", value: "recognition" },
                    { id: "4", text: "Work with prestigious brands", value: "prestigious_brands" },
                    { id: "5", text: "Develop new skills", value: "skill_development" },
                    { id: "6", text: "Build long-term client relationships", value: "client_relationships" }
                ],
                required: true,
                order: 8,
                isActive: true
            },
            {
                question: "What is your target annual income from art?",
                description: "Select your income goal",
                type: "multiple_choice",
                category: "motivation",
                options: [
                    { id: "1", text: "Under $10,000", value: "under_10k" },
                    { id: "2", text: "$10,000 - $25,000", value: "10k_25k" },
                    { id: "3", text: "$25,000 - $50,000", value: "25k_50k" },
                    { id: "4", text: "$50,000 - $100,000", value: "50k_100k" },
                    { id: "5", text: "Over $100,000", value: "over_100k" }
                ],
                required: true,
                order: 9,
                isActive: true
            },

            // Technical Skills Questions
            {
                question: "What software tools do you use?",
                description: "Select all that apply",
                type: "multiple_choice",
                category: "experience_level",
                options: [
                    { id: "1", text: "Adobe Photoshop", value: "photoshop" },
                    { id: "2", text: "Adobe Illustrator", value: "illustrator" },
                    { id: "3", text: "Adobe InDesign", value: "indesign" },
                    { id: "4", text: "Procreate", value: "procreate" },
                    { id: "5", text: "Blender", value: "blender" },
                    { id: "6", text: "Cinema 4D", value: "cinema4d" },
                    { id: "7", text: "Figma", value: "figma" },
                    { id: "8", text: "Traditional Media", value: "traditional" }
                ],
                required: true,
                order: 10,
                isActive: true
            },
            {
                question: "How would you rate your technical skills?",
                description: "Rate your overall technical proficiency",
                type: "rating",
                category: "experience_level",
                required: true,
                order: 11,
                isActive: true
            }
        ];

        // Insert questions
        const createdQuestions = await QuestionnaireQuestionModel.insertMany(questions);
        console.log(`Created ${createdQuestions.length} questionnaire questions`);

        // Create questionnaire template
        // const template = new QuestionnaireTemplateModel({
        //     name: "Artist Onboarding Questionnaire",
        //     description: "Comprehensive questionnaire for artist applications",
        //     version: "1.0",
        //     questions: createdQuestions.map(q => q._id),
        //     isActive: true
        // });

        // await template.save();
        // console.log('Created questionnaire template');
        // console.log('Questionnaire data seeding completed successfully');

    } catch (error) {
        console.error('Error seeding questionnaire data:', error);
        throw error; // Re-throw to allow calling code to handle
    }
};
