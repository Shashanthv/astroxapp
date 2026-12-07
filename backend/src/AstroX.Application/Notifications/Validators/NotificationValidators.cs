using AstroX.Application.Notifications.Contracts;
using FluentValidation;

namespace AstroX.Application.Notifications.Validators;

public sealed class SendAnnouncementRequestValidator : AbstractValidator<SendAnnouncementRequest>
{
    public SendAnnouncementRequestValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Message).NotEmpty().MaximumLength(2000);
    }
}
