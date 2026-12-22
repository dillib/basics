import { z } from 'zod';
import { FEEDBACK_REASONS } from "@shared/schema";
import { SUPPORT_PRIORITIES } from "@shared/support";
import type { Request, Response, NextFunction } from 'express';

/**
 * Validation schemas for API endpoints
 */

// Must stay in sync with the type values actually sent by the client forms:
// SupportPage (support/bug/feature/feedback) and ContactPage (general/support/
// billing/feedback/enterprise). A mismatch here means every real submission
// from those forms gets rejected with a 400 before it ever reaches storage.
export const SupportRequestSchema = z.object({
  email: z.string().email('Invalid email address'),
  type: z.enum(['support', 'bug', 'feature', 'feedback', 'billing', 'general', 'enterprise', 'other'], {
    errorMap: () => ({ message: 'Please select a valid request type' }),
  }),
  priority: z.enum(SUPPORT_PRIORITIES).default('normal'),
  subject: z.string().min(5, 'Subject must be at least 5 characters').max(200, 'Subject too long'),
  description: z.string().min(20, 'Description must be at least 20 characters').max(5000, 'Description too long'),
});

export const QuizAnswerSchema = z.object({
  questionId: z.string().uuid('Invalid question ID'),
  answer: z.number().int().min(0).max(3, 'Answer must be between 0 and 3'),
});

export const TopicGenerateSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(200, 'Title too long'),
  // Audience level (see shared/levels.ts). Optional; defaults to adult.
  level: z.enum(['kid', 'teen', 'adult']).default('adult'),
  // From search intake (Jev); optional hint for the writer.
  framing: z.enum(['why_it_works', 'how_to']).optional(),
});

export const TopicIntakeSchema = z.object({
  query: z.string().trim().min(2).max(200),
  // The reader picked one of our follow-up options: never ask again.
  clarified: z.boolean().optional(),
});

export const TopicUpdateSchema = z.object({
  title: z.string().min(3).max(200).optional(),
  description: z.string().max(1000).optional(),
  isPublic: z.boolean().optional(),
  isSample: z.boolean().optional(),
}).strict(); // Prevents unexpected fields

export const UserUpdateSchema = z.object({
  isAdmin: z.boolean().optional(),
  plan: z.enum(['free', 'pro']).optional(),
  proExpiresAt: z.string().datetime().nullable().optional(),
}).strict();

export const SupportRequestUpdateSchema = z.object({
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']).optional(),
  priority: z.enum(SUPPORT_PRIORITIES).optional(),
  resolvedAt: z.string().datetime().nullable().optional(),
  assignedAdminId: z.string().min(1).max(255).nullable().optional(),
}).strict();

export const MessageSchema = z.object({
  message: z.string().min(1, 'Message cannot be empty').max(5000, 'Message too long'),
});

export const TopicFeedbackSchema = z.object({
  vote: z.union([z.literal(1), z.literal(-1)]),
  reasons: z.array(z.enum(FEEDBACK_REASONS)).max(FEEDBACK_REASONS.length).optional(),
  comment: z.string().trim().max(1000, 'Please keep feedback under 1000 characters').optional(),
  // Random id the browser keeps, so anonymous readers get one vote each.
  visitorId: z.string().regex(/^[a-zA-Z0-9-]{8,64}$/).optional(),
});

// What the browser saw on the landing page; classified server-side (server/traffic.ts).
export const TopicViewSchema = z.object({
  referrer: z.string().max(2000).optional(),
  utmSource: z.string().max(200).optional(),
  utmMedium: z.string().max(200).optional(),
  internal: z.boolean().optional(),
});

export const WaitlistSchema = z.object({
  email: z.string().email('Please enter a valid email address').max(320),
  source: z.string().max(50).optional(),
});

export const TutorMessageSchema = z.object({
  content: z.string().min(1, 'Message cannot be empty').max(2000, 'Message is too long'),
});

export const ReviewGradeSchema = z.object({
  quality: z.number().int().min(0).max(5),
});

export const ReviewAnswerSchema = z.object({
  questionId: z.string().min(1).max(255),
  answer: z.number().int().min(0).max(9),
});

export const ProposalDecisionSchema = z.object({
  decision: z.enum(['approve', 'dismiss', 'done']),
});

export const ProgressUpdateSchema = z.object({
  principlesCompleted: z.number().int().min(0),
  totalPrinciples: z.number().int().min(0),
});

/**
 * Middleware factory to validate request body against a Zod schema
 */
export function validate<T extends z.ZodSchema>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      // Parse and validate request body
      const validated = schema.parse(req.body);

      // Replace request body with validated data (removes extra fields)
      req.body = validated;

      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        // Format validation errors for better readability
        const errors = error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message,
        }));

        res.status(400).json({
          message: 'Validation failed',
          errors,
        });
        return;
      }

      // Pass other errors to error handler
      next(error);
    }
  };
}

/**
 * Middleware to validate query parameters
 */
export function validateQuery<T extends z.ZodSchema>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const validated = schema.parse(req.query);
      req.query = validated as any;
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const errors = error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message,
        }));

        res.status(400).json({
          message: 'Query validation failed',
          errors,
        });
        return;
      }

      next(error);
    }
  };
}

/**
 * Query parameter schemas
 */
export const PaginationSchema = z.object({
  limit: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(100)).default('50'),
  offset: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(0)).default('0'),
}).partial();

export const DateRangeSchema = z.object({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
}).partial();
