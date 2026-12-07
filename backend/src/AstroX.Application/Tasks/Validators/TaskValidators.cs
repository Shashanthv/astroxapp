using AstroX.Application.Tasks.Contracts;
using FluentValidation;

namespace AstroX.Application.Tasks.Validators;

public sealed class CreateTaskRequestValidator : AbstractValidator<CreateTaskRequest>
{
    public CreateTaskRequestValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Description).MaximumLength(4000);
        RuleFor(x => x.Priority).IsInEnum();
        RuleFor(x => x)
            .Must(x => !x.StartDateUtc.HasValue || !x.DueDateUtc.HasValue || x.DueDateUtc >= x.StartDateUtc)
            .WithMessage("Due date cannot be earlier than start date.");
    }
}

public sealed class UpdateTaskRequestValidator : AbstractValidator<UpdateTaskRequest>
{
    public UpdateTaskRequestValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Description).MaximumLength(4000);
        RuleFor(x => x.Priority).IsInEnum();
        RuleFor(x => x)
            .Must(x => !x.StartDateUtc.HasValue || !x.DueDateUtc.HasValue || x.DueDateUtc >= x.StartDateUtc)
            .WithMessage("Due date cannot be earlier than start date.");
    }
}

public sealed class UpdateTaskStatusRequestValidator : AbstractValidator<UpdateTaskStatusRequest>
{
    public UpdateTaskStatusRequestValidator()
    {
        RuleFor(x => x.Status).IsInEnum();
        RuleFor(x => x.Comment).MaximumLength(2000);
    }
}

public sealed class AddTaskCommentRequestValidator : AbstractValidator<AddTaskCommentRequest>
{
    public AddTaskCommentRequestValidator()
    {
        RuleFor(x => x.Content).NotEmpty().MaximumLength(2000);
    }
}

public sealed class ReviewTaskRequestValidator : AbstractValidator<ReviewTaskRequest>
{
    public ReviewTaskRequestValidator()
    {
        RuleFor(x => x.Comment).MaximumLength(2000);
    }
}
