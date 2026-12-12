package com.keyline;

import java.util.TimeZone;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class KeyLineApplication {

	public static void main(String[] args) {
		// 서버가 어느 지역에 배포되든(Render는 UTC) 화면에 찍히는 시각은 한국 시각으로 통일한다.
		TimeZone.setDefault(TimeZone.getTimeZone("Asia/Seoul"));
		SpringApplication.run(KeyLineApplication.class, args);
	}
}
