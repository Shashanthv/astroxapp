using AstroX.Application.Reminders.Contracts;
using FluentValidation;

namespace AstroX.Application.Reminders.Validators;

public sealed class SaveReminderRequestValidator : AbstractValidator<SaveReminderRequest>
{
    public SaveReminderRequestValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
        RuleFor(x => x.RemindAtUtc).NotEmpty();
    }
}

public sealed class SnoozeReminderRequestValidator : AbstractValidator<SnoozeReminderRequest>
{
    public SnoozeReminderRequestValidator()
    {
        RuleFor(x => x.SnoozeMinutes).InclusiveBetween(1, 10080);
    }
}
