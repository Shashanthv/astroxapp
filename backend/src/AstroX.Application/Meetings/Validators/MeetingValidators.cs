using AstroX.Application.Meetings.Contracts;
using FluentValidation;

namespace AstroX.Application.Meetings.Validators;

public sealed class SaveMeetingRequestValidator : AbstractValidator<SaveMeetingRequest>
{
    public SaveMeetingRequestValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
        RuleFor(x => x.EndTime).GreaterThan(x => x.StartTime).WithMessage("EndTime must be after StartTime.");
        RuleFor(x => x.ReminderMinutesBefore).InclusiveBetween(0, 1440);
    }
}

public sealed class RescheduleMeetingRequestValidator : AbstractValidator<RescheduleMeetingRequest>
{
    public RescheduleMeetingRequestValidator()
    {
        RuleFor(x => x.EndTime).GreaterThan(x => x.StartTime).WithMessage("EndTime must be after StartTime.");
    }
}

public sealed class AddMeetingNoteRequestValidator : AbstractValidator<AddMeetingNoteRequest>
{
    public AddMeetingNoteRequestValidator()
    {
        RuleFor(x => x.Summary).NotEmpty();
    }
}

public sealed class ConvertMeetingNoteToTaskRequestValidator : AbstractValidator<ConvertMeetingNoteToTaskRequest>
{
    public ConvertMeetingNoteToTaskRequestValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
    }
}
