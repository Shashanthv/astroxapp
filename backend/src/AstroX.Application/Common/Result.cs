namespace AstroX.Application.Common;

public sealed record AppError(string Code, string Message, int StatusCode = 400);

public sealed class Result<T>
{
    public bool IsSuccess { get; }
    public T? Value { get; }
    public AppError? Error { get; }

    private Result(bool isSuccess, T? value, AppError? error)
    {
        IsSuccess = isSuccess;
        Value = value;
        Error = error;
    }

    public static Result<T> Success(T value) => new(true, value, null);
    public static Result<T> Failure(string code, string message, int statusCode = 400) =>
        new(false, default, new AppError(code, message, statusCode));
    public static Result<T> Failure(AppError error) => new(false, default, error);
}

public sealed class Result
{
    public bool IsSuccess { get; }
    public AppError? Error { get; }

    private Result(bool isSuccess, AppError? error)
    {
        IsSuccess = isSuccess;
        Error = error;
    }

    public static Result Success() => new(true, null);
    public static Result Failure(string code, string message, int statusCode = 400) =>
        new(false, new AppError(code, message, statusCode));
    public static Result Failure(AppError error) => new(false, error);
}

public sealed record PagedResult<T>(
    IReadOnlyList<T> Items,
    int Page,
    int PageSize,
    int TotalCount)
{
    public int TotalPages => PageSize <= 0 ? 0 : (int)Math.Ceiling(TotalCount / (double)PageSize);
}
