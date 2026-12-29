/**
 * @openapi
 * components:
 *   schemas:
 *     QuestionnaireQuestionInput:
 *       type: object
 *       required:
 *         - question
 *         - type
 *         - category
 *       properties:
 *         question:
 *           type: string
 *           minLength: 5
 *           maxLength: 500
 *           example: "What is your primary artistic style?"
 *         description:
 *           type: string
 *           maxLength: 1000
 *           example: "Select the style that best represents your work"
 *         type:
 *           type: string
 *           enum: [text, multiple_choice, rating, boolean]
 *           example: "multiple_choice"
 *         category:
 *           type: string
 *           enum: [artistic_style, project_preferences, collaboration, business_goals, technical_skills]
 *           example: "artistic_style"
 *         options:
 *           type: array
 *           items:
 *             type: object
 *             properties:
 *               id:
 *                 type: string
 *                 example: "1"
 *               text:
 *                 type: string
 *                 example: "Digital Art"
 *               value:
 *                 type: string
 *                 example: "digital_art"
 *         required:
 *           type: boolean
 *           default: true
 *         order:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *     QuestionnaireTemplateInput:
 *       type: object
 *       required:
 *         - name
 *         - version
 *         - questionIds
 *       properties:
 *         name:
 *           type: string
 *           minLength: 3
 *           maxLength: 100
 *           example: "Artist Onboarding Questionnaire"
 *         description:
 *           type: string
 *           maxLength: 500
 *           example: "Comprehensive questionnaire for artist applications"
 *         version:
 *           type: string
 *           minLength: 1
 *           maxLength: 20
 *           example: "1.0"
 *         questionIds:
 *           type: array
 *           items:
 *             type: string
 *             pattern: '^[0-9a-fA-F]{24}$'
 *           example: ["507f1f77bcf86cd799439011", "507f1f77bcf86cd799439012"]
 */

/**
 * @openapi
 * /api/admin/questionnaire/questions:
 *   post:
 *     summary: Create questionnaire question (Admin only)
 *     description: Creates a new questionnaire question for artist applications
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Admin - Questionnaire Management
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/QuestionnaireQuestionInput'
 *     responses:
 *       201:
 *         description: Question created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Questionnaire question created successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     question:
 *                       $ref: '#/components/schemas/QuestionnaireQuestion'
 *       400:
 *         description: Validation error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Validation error
 *                 errors:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       field:
 *                         type: string
 *                         example: question
 *                       message:
 *                         type: string
 *                         example: question is required
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden (not an admin)
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/admin/questionnaire/questions/{questionId}:
 *   put:
 *     summary: Update questionnaire question (Admin only)
 *     description: Updates an existing questionnaire question
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Admin - Questionnaire Management
 *     parameters:
 *       - in: path
 *         name: questionId
 *         required: true
 *         schema:
 *           type: string
 *         description: Question ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               question:
 *                 type: string
 *                 example: "What is your primary artistic style?"
 *               description:
 *                 type: string
 *                 example: "Select the style that best represents your work"
 *               type:
 *                 type: string
 *                 enum: [text, multiple_choice, rating, boolean]
 *               category:
 *                 type: string
 *                 enum: [artistic_style, project_preferences, collaboration, business_goals, technical_skills]
 *               options:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                     text:
 *                       type: string
 *                     value:
 *                       type: string
 *               required:
 *                 type: boolean
 *               order:
 *                 type: integer
 *               isActive:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Question updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Questionnaire question updated successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     question:
 *                       $ref: '#/components/schemas/QuestionnaireQuestion'
 *       404:
 *         description: Question not found
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden (not an admin)
 *   delete:
 *     summary: Delete questionnaire question (Admin only)
 *     description: Soft deletes a questionnaire question (sets isActive to false)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Admin - Questionnaire Management
 *     parameters:
 *       - in: path
 *         name: questionId
 *         required: true
 *         schema:
 *           type: string
 *         description: Question ID
 *     responses:
 *       200:
 *         description: Question deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Questionnaire question deleted successfully
 *                 data:
 *                   type: null
 *       400:
 *         description: Cannot delete question used in active templates
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Cannot delete question that is used in active templates
 *                 data:
 *                   type: object
 *                   properties:
 *                     usedInTemplates:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: string
 *                           name:
 *                             type: string
 *                           version:
 *                             type: string
 *       404:
 *         description: Question not found
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden (not an admin)
 */



export { };
