#!/usr/bin/env python3
import json
import sys
import urllib.request
import urllib.parse
from datetime import datetime

# Force UTF-8 encoding for stdout to handle emojis and box drawing characters on Windows
if hasattr(sys.stdout, 'reconfigure'):
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

# Open-Meteo API URL for San Francisco (Latitude: 37.7749, Longitude: -122.4194)
LATITUDE = 37.7749
LONGITUDE = -122.4194
API_URL = f"https://api.open-meteo.com/v1/forecast?latitude={LATITUDE}&longitude={LONGITUDE}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m&timezone=auto"


# ANSI Escape Sequences for styling (if outputting to terminal)
use_color = sys.stdout.isatty()

RESET = "\033[0m" if use_color else ""
BOLD = "\033[1m" if use_color else ""
DIM = "\033[2m" if use_color else ""
CYAN = "\033[36m" if use_color else ""
YELLOW = "\033[33m" if use_color else ""
BLUE = "\033[34m" if use_color else ""
GREEN = "\033[32m" if use_color else ""
MAGENTA = "\033[35m" if use_color else ""
RED = "\033[31m" if use_color else ""
BG_DARK = "\033[48;5;234m" if use_color else ""

WMO_CODES = {
    0: ("Clear sky", "☀️"),
    1: ("Mainly clear", "🌤️"),
    2: ("Partly cloudy", "⛅"),
    3: ("Overcast", "☁️"),
    45: ("Fog", "🌫️"),
    48: ("Depositing rime fog", "🌫️"),
    51: ("Light drizzle", "🌧️"),
    53: ("Moderate drizzle", "🌧️"),
    55: ("Dense drizzle", "🌧️"),
    56: ("Light freezing drizzle", "🌧️❄️"),
    57: ("Dense freezing drizzle", "🌧️❄️"),
    61: ("Slight rain", "🌦️"),
    63: ("Moderate rain", "🌧️"),
    65: ("Heavy rain", "🌧️"),
    66: ("Light freezing rain", "🌧️❄️"),
    67: ("Heavy freezing rain", "🌧️❄️"),
    71: ("Slight snow fall", "🌨️"),
    73: ("Moderate snow fall", "🌨️"),
    75: ("Heavy snow fall", "❄️"),
    77: ("Snow grains", "❄️"),
    80: ("Slight rain showers", "🌦️"),
    81: ("Moderate rain showers", "🌧️"),
    82: ("Violent rain showers", "🌧️"),
    85: ("Slight snow showers", "🌨️"),
    86: ("Heavy snow showers", "❄️"),
    95: ("Thunderstorm", "⛈️"),
    96: ("Thunderstorm with slight hail", "⛈️🌨️"),
    99: ("Thunderstorm with heavy hail", "⛈️❄️")
}

def get_wind_direction(degrees):
    """Convert wind direction in degrees to a compass direction."""
    val = int((degrees / 22.5) + 0.5)
    directions = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
    return directions[val % 16]

def get_weather():
    """Fetch current weather from Open-Meteo API and display a formatted report."""
    req = urllib.request.Request(
        API_URL, 
        headers={'User-Agent': 'Mozilla/5.0 (Weather CLI agent)'}
    )
    
    try:
        with urllib.request.urlopen(req) as response:
            if response.status != 200:
                print(f"{RED}Error: Received status code {response.status} from weather API.{RESET}")
                return
            
            data = json.loads(response.read().decode())
    except urllib.error.URLError as e:
        print(f"{RED}Network error: Failed to connect to weather API.{RESET}")
        print(f"Details: {e}")
        return
    except json.JSONDecodeError:
        print(f"{RED}Error: Failed to parse API response as JSON.{RESET}")
        return

    current = data.get("current", {})
    units = data.get("current_units", {})
    
    if not current:
        print(f"{RED}Error: No weather data found in the response.{RESET}")
        return

    # Extract weather values
    temp = current.get("temperature_2m")
    temp_unit = units.get("temperature_2m", "°C")
    
    apparent_temp = current.get("apparent_temperature")
    apparent_temp_unit = units.get("apparent_temperature", "°C")
    
    humidity = current.get("relative_humidity_2m")
    humidity_unit = units.get("relative_humidity_2m", "%")
    
    wmo_code = current.get("weather_code", 0)
    condition, emoji = WMO_CODES.get(wmo_code, ("Unknown condition", "❓"))
    
    is_day = current.get("is_day", 1)
    day_night_str = "Day" if is_day else "Night"
    day_night_emoji = "☀️" if is_day else "🌙"
    
    wind_speed = current.get("wind_speed_10m")
    wind_speed_unit = units.get("wind_speed_10m", "km/h")
    wind_direction = current.get("wind_direction_10m", 0)
    wind_dir_str = get_wind_direction(wind_direction)
    wind_gusts = current.get("wind_gusts_10m")
    wind_gusts_unit = units.get("wind_gusts_10m", "km/h")
    
    cloud_cover = current.get("cloud_cover")
    cloud_cover_unit = units.get("cloud_cover", "%")
    
    pressure = current.get("pressure_msl")
    pressure_unit = units.get("pressure_msl", "hPa")
    
    precipitation = current.get("precipitation", 0.0)
    precip_unit = units.get("precipitation", "mm")
    
    rain = current.get("rain", 0.0)
    showers = current.get("showers", 0.0)
    snowfall = current.get("snowfall", 0.0)
    
    time_str = current.get("time", "")
    try:
        # Parse ISO8601 time
        dt = datetime.fromisoformat(time_str)
        formatted_time = dt.strftime("%Y-%m-%d %I:%M %p Local")
    except ValueError:
        formatted_time = time_str

    # Print weather card
    border_char = "═"
    print(f"\n{BOLD}{CYAN}╔{border_char * 52}╗{RESET}")
    print(f"{BOLD}{CYAN}║{RESET} {BOLD}{YELLOW}WEATHER REPORT: SAN FRANCISCO, CA{RESET}                      {BOLD}{CYAN}║{RESET}")
    print(f"{BOLD}{CYAN}╠{border_char * 52}╣{RESET}")
    
    # Condition & Temp Row
    condition_str = f"{emoji} {condition} ({day_night_str} {day_night_emoji})"
    print(f"{BOLD}{CYAN}║{RESET} {BOLD}Condition:{RESET} {condition_str:<40} {BOLD}{CYAN}║{RESET}")
    
    temp_str = f"{temp}{temp_unit}"
    apparent_str = f"{apparent_temp}{apparent_temp_unit}"
    print(f"{BOLD}{CYAN}║{RESET} {BOLD}Temperature:{RESET} {temp_str:<15} {BOLD}Feels Like:{RESET} {apparent_str:<13} {BOLD}{CYAN}║{RESET}")
    
    print(f"{BOLD}{CYAN}╠{border_char * 52}╣{RESET}")
    
    # Details Row 1: Humidity & Wind
    humidity_str = f"{humidity}{humidity_unit}"
    wind_str = f"{wind_speed} {wind_speed_unit} ({wind_dir_str})"
    print(f"{BOLD}{CYAN}║{RESET} {BOLD}Humidity:{RESET}    {humidity_str:<15} {BOLD}Wind Speed:{RESET} {wind_str:<13} {BOLD}{CYAN}║{RESET}")
    
    # Details Row 2: Clouds & Wind Gusts
    clouds_str = f"{cloud_cover}{cloud_cover_unit}"
    gusts_str = f"{wind_gusts} {wind_gusts_unit}" if wind_gusts else "N/A"
    print(f"{BOLD}{CYAN}║{RESET} {BOLD}Cloud Cover:{RESET} {clouds_str:<15} {BOLD}Wind Gusts:{RESET} {gusts_str:<13} {BOLD}{CYAN}║{RESET}")
    
    # Details Row 3: Pressure & Precipitation
    press_str = f"{pressure} {pressure_unit}"
    precip_str = f"{precipitation} {precip_unit}"
    print(f"{BOLD}{CYAN}║{RESET} {BOLD}Pressure:{RESET}    {press_str:<15} {BOLD}Precipitation:{RESET} {precip_str:<10} {BOLD}{CYAN}║{RESET}")
    
    # Conditional Rain/Snow info if there is any
    if rain > 0 or showers > 0 or snowfall > 0:
        precip_details = []
        if rain > 0:
            precip_details.append(f"Rain: {rain}mm")
        if showers > 0:
            precip_details.append(f"Showers: {showers}mm")
        if snowfall > 0:
            precip_details.append(f"Snow: {snowfall}cm")
        details_str = ", ".join(precip_details)
        print(f"{BOLD}{CYAN}║{RESET} {BOLD}Details:{RESET}     {details_str:<43} {BOLD}{CYAN}║{RESET}")

    print(f"{BOLD}{CYAN}╠{border_char * 52}╣{RESET}")
    
    # Footer
    print(f"{BOLD}{CYAN}║{RESET} {DIM}Last Updated: {formatted_time:<37}{RESET} {BOLD}{CYAN}║{RESET}")
    print(f"{BOLD}{CYAN}╚{border_char * 52}╝{RESET}\n")

if __name__ == "__main__":
    get_weather()
